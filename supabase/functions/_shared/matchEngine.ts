import type { SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2.47.10';
import { broadcastEvent } from './realtime.ts';

const ROUND_SETTLING_SEC = 15;
const ROUND_REVIEW_SEC = 8;
const CHAMPIONSHIP_REVIEW_SEC = 5;
const CHAMPIONSHIP_WIN_XP = 100;
const CHAMPIONSHIP_RUNNER_UP_XP = 40;
const DEFAULT_TOTAL_ROUNDS = 7;
const DISCONNECT_GRACE_SEC = 60;
const BASE_CORRECT_POINTS = 100;
const MAX_SPEED_BONUS = 50;

export async function buildMatchSnapshot(
  supabase: SupabaseClient,
  matchId: string,
  viewerUserId: string
) {
  const { data: match, error: matchErr } = await supabase
    .from('matches')
    .select('*, rooms!inner(room_code)')
    .eq('id', matchId)
    .single();

  if (matchErr || !match) {
    throw new Error('Match not found');
  }

  const { data: participants } = await supabase
    .from('match_participants')
    .select('*, users!inner(id, username, avatar)')
    .eq('match_id', matchId);

  const { data: round } = await supabase
    .from('match_rounds')
    .select('*, questions!inner(id, question_key, round_number, type, difficulty, topic, prompt, time_limit_sec, options, code, visible_tests)')
    .eq('match_id', matchId)
    .eq('round_number', match.round_number)
    .maybeSingle();

  const { data: submissions } = round
    ? await supabase
        .from('submissions')
        .select('id, user_id, attempt_number, verdict, solve_ms, message, test_results')
        .eq('match_id', matchId)
        .eq('question_id', round.question_id)
        .order('received_at', { ascending: false })
    : { data: [] };

  const submittedUserIds = new Set<string>();
  let myLatest: Record<string, unknown> | null = null;
  let myUsedAttempts = 0;

  for (const sub of submissions ?? []) {
    if (sub.verdict === 'ACCEPTED' || (round?.questions?.type === 'MCQ' && sub.verdict !== 'INTERNAL_ERROR')) {
      submittedUserIds.add(sub.user_id);
    }
    if (sub.user_id === viewerUserId) {
      if (!myLatest) myLatest = sub;
      if (sub.verdict !== 'INTERNAL_ERROR') myUsedAttempts++;
    }
  }

  const maxAttempts = round?.questions?.type === 'MCQ' ? 1 : 3;
  const viewerParticipant = (participants ?? []).find((p) => p.user_id === viewerUserId);
  const viewerLang = (viewerParticipant?.language as string | undefined) ?? 'JAVA';

  let lastResult = null;
  if (match.phase === 'ROUND_REVIEW' && round) {
    const { data: rResult } = await supabase
      .from('round_results')
      .select('*')
      .eq('match_id', matchId)
      .eq('round_number', match.round_number)
      .eq('user_id', viewerUserId)
      .maybeSingle();

    const { data: secret } = await supabase
      .from('question_secrets')
      .select('evaluation, code, explanation')
      .eq('question_id', round.question_id)
      .single();

    lastResult = {
      roundNumber: match.round_number,
      voided: round.voided,
      speedBonusAwarded: round.speed_bonus_awarded,
      speedBonusReason: round.speed_bonus_reason,
      myResult: rResult
        ? {
            userId: rResult.user_id,
            correct: rResult.correct,
            solveMs: rResult.solve_ms,
            basePoints: rResult.base_points,
            speedBonus: rResult.speed_bonus,
            totalPoints: rResult.base_points + rResult.speed_bonus,
          }
        : null,
      correctOptionId: secret?.evaluation?.correctOptionId ?? null,
      referenceSolution:
        secret?.code?.[viewerLang]?.referenceSolution ??
        secret?.code?.JAVA?.referenceSolution ??
        null,
      explanation: secret?.explanation ?? null,
    };
  }

  let standings = null;
  if (match.phase === 'ROUND_REVIEW' || match.phase === 'MATCH_COMPLETE') {
    const sorted = [...(participants ?? [])].sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      if (b.correct_count !== a.correct_count) return b.correct_count - a.correct_count;
      if (a.total_solve_ms !== b.total_solve_ms) return a.total_solve_ms - b.total_solve_ms;
      if (b.first_correct_count !== a.first_correct_count) return b.first_correct_count - a.first_correct_count;
      return a.user_id.localeCompare(b.user_id);
    });
    standings = sorted.map((p, idx) => ({
      id: p.users.id,
      username: p.users.username,
      avatar: p.users.avatar,
      position: idx + 1,
      score: p.score,
      correctCount: p.correct_count,
      totalSolveMs: p.total_solve_ms,
      firstCorrectCount: p.first_correct_count,
    }));
  }

  const q = round?.questions;
  const qCode = q?.code?.[viewerLang] ?? q?.code?.JAVA ?? null;
  const publicQuestion =
    q && match.phase !== 'COUNTDOWN' && match.phase !== 'MATCH_COMPLETE' && match.phase !== 'ABANDONED'
      ? {
          id: q.id,
          questionKey: q.question_key,
          roundNumber: q.round_number,
          type: q.type,
          difficulty: q.difficulty,
          topic: q.topic,
          prompt: q.prompt,
          timeLimitSec: q.time_limit_sec,
          options: q.options,
          code: qCode,
          codeByLang: q.code ?? undefined,
          visibleTests: q.visible_tests ?? [],
        }
      : null;

  const format = (match.format ?? 'STANDARD') as 'STANDARD' | 'CHAMPIONSHIP';
  const isChampionship = format === 'CHAMPIONSHIP';

  let championship = null;
  if (isChampionship) {
    const spotsTotal = Number(match.championship_spots ?? round?.spots_total ?? 1);
    const qualifiedCount = (participants ?? []).filter(
      (p) => p.championship_status === 'QUALIFIED' || p.championship_status === 'CHAMPION'
    ).length;
    const rawCooldown = viewerParticipant?.mcq_cooldown_until
      ? new Date(viewerParticipant.mcq_cooldown_until).getTime()
      : null;
    championship = {
      stage: (match.championship_stage ?? round?.stage ?? 'SF') as 'QF' | 'SF' | 'FINAL',
      spotsTotal,
      qualifiedCount,
      spotsRemaining: Math.max(0, spotsTotal - qualifiedCount),
      mcqCooldownUntil: rawCooldown && rawCooldown > Date.now() ? rawCooldown : null,
      suddenDeath: Number(match.sudden_death_count ?? 0) > 0,
      bracket: (participants ?? []).map((p) => ({
        id: p.users.id,
        username: p.users.username,
        avatar: p.users.avatar,
        status: (p.championship_status ?? 'ACTIVE') as 'ACTIVE' | 'QUALIFIED' | 'ELIMINATED' | 'CHAMPION',
        eliminatedRound: p.eliminated_round ?? null,
        qualifiedRound: p.qualified_round ?? null,
      })),
    };
  }

  return {
    matchId: match.id,
    roomCode: match.rooms.room_code,
    format,
    mode: match.mode ?? 'MIX',
    phase: match.phase,
    roundNumber: match.round_number,
    totalRounds: Number(match.total_rounds ?? DEFAULT_TOTAL_ROUNDS),
    serverNow: Date.now(),
    phaseEndsAt: match.phase_ends_at ? new Date(match.phase_ends_at).getTime() : null,
    participants: (participants ?? []).map((p) => ({
      id: p.users.id,
      username: p.users.username,
      avatar: p.users.avatar,
      connected: p.disconnected_at === null && p.left_at === null,
      left: p.left_at !== null,
      status: submittedUserIds.has(p.user_id) ? 'SUBMITTED' : 'SOLVING',
      score: p.score,
      championshipStatus: isChampionship ? (p.championship_status ?? 'ACTIVE') : undefined,
      eliminatedRound: isChampionship ? (p.eliminated_round ?? null) : undefined,
      qualifiedRound: isChampionship ? (p.qualified_round ?? null) : undefined,
    })),
    question: publicQuestion,
    me: myLatest
      ? {
          id: myLatest.id,
          attemptNumber: myLatest.attempt_number,
          attemptsRemaining: Math.max(0, maxAttempts - myUsedAttempts),
          verdict: myLatest.verdict,
          solveMs: myLatest.solve_ms,
          message: myLatest.message,
          testResults: myLatest.test_results ?? [],
          cooldownUntil: championship?.mcqCooldownUntil ?? null,
        }
      : null,
    lastResult,
    standings,
    championship,
  };
}

export async function broadcastMatchSnapshots(
  supabase: SupabaseClient,
  matchId: string
): Promise<void> {
  const { data: participants } = await supabase
    .from('match_participants')
    .select('user_id')
    .eq('match_id', matchId);

  for (const p of participants ?? []) {
    const snap = await buildMatchSnapshot(supabase, matchId, p.user_id);
    await broadcastEvent(`match:${matchId}:user:${p.user_id}`, 'match:state', snap);
  }
}

export async function tryAdvanceMatch(
  supabase: SupabaseClient,
  matchId: string
): Promise<boolean> {
  const { data: match } = await supabase
    .from('matches')
    .select('*')
    .eq('id', matchId)
    .single();

  if (!match || match.phase === 'MATCH_COMPLETE' || match.phase === 'ABANDONED') {
    return false;
  }

  const now = new Date();
  const endsAt = match.phase_ends_at ? new Date(match.phase_ends_at) : null;

  // In ROUND_SETTLING, if nothing is PENDING we can settle immediately without waiting 15s
  let skipDeadlineCheck = false;
  if (match.phase === 'ROUND_SETTLING') {
    const { data: roundRow } = await supabase
      .from('match_rounds')
      .select('question_id')
      .eq('match_id', matchId)
      .eq('round_number', match.round_number)
      .maybeSingle();

    if (roundRow) {
      const { count } = await supabase
        .from('submissions')
        .select('id', { count: 'exact', head: true })
        .eq('match_id', matchId)
        .eq('question_id', roundRow.question_id)
        .eq('verdict', 'PENDING');
      if ((count ?? 0) === 0) {
        skipDeadlineCheck = true;
      }
    }
  }

  if (!skipDeadlineCheck && endsAt && endsAt.getTime() > now.getTime()) {
    return false;
  }

  if (match.phase === 'COUNTDOWN') {
    const { data: round } = await supabase
      .from('match_rounds')
      .select('*, questions!inner(time_limit_sec)')
      .eq('match_id', matchId)
      .eq('round_number', match.round_number)
      .single();

    const deadline = new Date(now.getTime() + (round?.questions?.time_limit_sec ?? 45) * 1000);
    const { data: ok } = await supabase.rpc('advance_phase', {
      p_match_id: matchId,
      p_expected_phase: 'COUNTDOWN',
      p_expected_round: match.round_number,
      p_next_phase: 'ROUND_ACTIVE',
      p_next_round: match.round_number,
      p_phase_ends_at: deadline.toISOString(),
    });
    if (!ok) return false;

    await supabase
      .from('match_rounds')
      .update({ started_at: now.toISOString(), deadline_at: deadline.toISOString() })
      .eq('match_id', matchId)
      .eq('round_number', match.round_number);

    await broadcastMatchSnapshots(supabase, matchId);
    return true;
  }

  if (match.phase === 'ROUND_ACTIVE') {
    const settlingEnds = new Date(now.getTime() + ROUND_SETTLING_SEC * 1000);
    const { data: ok } = await supabase.rpc('advance_phase', {
      p_match_id: matchId,
      p_expected_phase: 'ROUND_ACTIVE',
      p_expected_round: match.round_number,
      p_next_phase: 'ROUND_SETTLING',
      p_next_round: match.round_number,
      p_phase_ends_at: settlingEnds.toISOString(),
    });
    if (!ok) return false;

    // Immediately settle into ROUND_REVIEW if no submissions are PENDING
    const settled = await tryAdvanceMatch(supabase, matchId);
    if (!settled) {
      await broadcastMatchSnapshots(supabase, matchId);
    }
    return true;
  }

  const totalRounds = Number(match.total_rounds ?? DEFAULT_TOTAL_ROUNDS);
  const isChampionship = (match.format ?? 'STANDARD') === 'CHAMPIONSHIP';

  if (match.phase === 'ROUND_SETTLING') {
    const { data: round } = await supabase
      .from('match_rounds')
      .select('*, questions!inner(time_limit_sec, type)')
      .eq('match_id', matchId)
      .eq('round_number', match.round_number)
      .single();

    const { data: pendingSubs } = await supabase
      .from('submissions')
      .select('id')
      .eq('match_id', matchId)
      .eq('question_id', round.question_id)
      .eq('verdict', 'PENDING');

    const voided = (pendingSubs?.length ?? 0) > 0;

    const { data: participants } = await supabase
      .from('match_participants')
      .select('*')
      .eq('match_id', matchId);

    if (isChampionship) {
      const qualifiedPlayers = (participants ?? []).filter(
        (p) => p.championship_status === 'QUALIFIED'
      );

      // Edge case: 0 players qualified when timer expired -> Sudden Death rematch (up to 2x)
      if (qualifiedPlayers.length === 0) {
        const sdCount = Number(match.sudden_death_count ?? 0);
        if (sdCount < 2) {
          const { data: usedRounds } = await supabase
            .from('match_rounds')
            .select('question_id')
            .eq('match_id', matchId);
          const usedIds = new Set((usedRounds ?? []).map((r) => r.question_id));
          const { data: pool } = await supabase
            .from('questions')
            .select('id, time_limit_sec, question_sets!inner(status)')
            .eq('type', round.questions.type)
            .eq('question_sets.status', 'PUBLISHED');

          const candidates = (pool ?? []).filter((q) => !usedIds.has(q.id));
          const picked = candidates[Math.floor(Math.random() * candidates.length)] ?? (pool ?? [])[0];
          if (picked) {
            const sdDeadline = new Date(now.getTime() + (picked.time_limit_sec ?? 45) * 1000);
            const { data: okSd } = await supabase.rpc('advance_phase', {
              p_match_id: matchId,
              p_expected_phase: 'ROUND_SETTLING',
              p_expected_round: match.round_number,
              p_next_phase: 'ROUND_ACTIVE',
              p_next_round: match.round_number,
              p_phase_ends_at: sdDeadline.toISOString(),
            });
            if (okSd) {
              await supabase
                .from('matches')
                .update({ sudden_death_count: sdCount + 1 })
                .eq('id', matchId);
              await supabase
                .from('match_rounds')
                .update({
                  question_id: picked.id,
                  started_at: now.toISOString(),
                  deadline_at: sdDeadline.toISOString(),
                })
                .eq('match_id', matchId)
                .eq('round_number', match.round_number);
              await supabase
                .from('match_participants')
                .update({ mcq_cooldown_until: null })
                .eq('match_id', matchId)
                .eq('championship_status', 'ACTIVE');
              await broadcastMatchSnapshots(supabase, matchId);
              return true;
            }
          }
        }

        // Fallback if still 0 after Sudden Death retries: abandon & reset room
        const { data: okAbandon } = await supabase.rpc('advance_phase', {
          p_match_id: matchId,
          p_expected_phase: 'ROUND_SETTLING',
          p_expected_round: match.round_number,
          p_next_phase: 'ABANDONED',
          p_next_round: match.round_number,
          p_phase_ends_at: null,
        });
        if (!okAbandon) return false;
        await supabase
          .from('match_participants')
          .update({ championship_status: 'ELIMINATED', eliminated_round: match.round_number })
          .eq('match_id', matchId)
          .eq('championship_status', 'ACTIVE');
        const nextExpiry = new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString();
        await supabase.from('rooms').update({ status: 'WAITING', expires_at: nextExpiry }).eq('id', match.room_id);
        await supabase.from('room_players').update({ ready: false }).eq('room_id', match.room_id);
        await broadcastMatchSnapshots(supabase, matchId);
        return true;
      }

      // Eliminate remaining ACTIVE players
      await supabase
        .from('match_participants')
        .update({ championship_status: 'ELIMINATED', eliminated_round: match.round_number })
        .eq('match_id', matchId)
        .eq('championship_status', 'ACTIVE');

      // Final round or only 1 player remains -> Crown Champion immediately!
      if (match.round_number >= totalRounds || qualifiedPlayers.length === 1 && match.round_number === totalRounds) {
        const champion = qualifiedPlayers[0]!;
        const { data: okDone } = await supabase.rpc('advance_phase', {
          p_match_id: matchId,
          p_expected_phase: 'ROUND_SETTLING',
          p_expected_round: match.round_number,
          p_next_phase: 'MATCH_COMPLETE',
          p_next_round: match.round_number,
          p_phase_ends_at: null,
        });
        if (!okDone) return false;

        await supabase
          .from('match_participants')
          .update({ championship_status: 'CHAMPION', final_position: 1, score: 1000 })
          .eq('match_id', matchId)
          .eq('user_id', champion.user_id);

        await supabase.rpc('award_championship_xp', {
          p_match_id: matchId,
          p_user_id: champion.user_id,
          p_amount: CHAMPIONSHIP_WIN_XP,
          p_reason: 'Championship Winner',
        });

        const runnerUps = (participants ?? []).filter(
          (p) => p.user_id !== champion.user_id && p.championship_status === 'ACTIVE'
        );
        for (const ru of runnerUps) {
          await supabase
            .from('match_participants')
            .update({ final_position: 2, score: 500 })
            .eq('match_id', matchId)
            .eq('user_id', ru.user_id);
          await supabase.rpc('award_championship_xp', {
            p_match_id: matchId,
            p_user_id: ru.user_id,
            p_amount: CHAMPIONSHIP_RUNNER_UP_XP,
            p_reason: 'Championship Finalist',
          });
        }

        const nextExpiry = new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString();
        await supabase.from('rooms').update({ status: 'WAITING', expires_at: nextExpiry }).eq('id', match.room_id);
        await supabase.from('room_players').update({ ready: false }).eq('room_id', match.room_id);
        await broadcastMatchSnapshots(supabase, matchId);
        return true;
      }

      // Otherwise QF or SF finished -> 5s Bracket Reveal in ROUND_REVIEW
      const reviewEnds = new Date(now.getTime() + CHAMPIONSHIP_REVIEW_SEC * 1000);
      const { data: okRev } = await supabase.rpc('advance_phase', {
        p_match_id: matchId,
        p_expected_phase: 'ROUND_SETTLING',
        p_expected_round: match.round_number,
        p_next_phase: 'ROUND_REVIEW',
        p_next_round: match.round_number,
        p_phase_ends_at: reviewEnds.toISOString(),
      });
      if (!okRev) return false;
      await supabase
        .from('match_rounds')
        .update({ closed_at: now.toISOString() })
        .eq('match_id', matchId)
        .eq('round_number', match.round_number);
      await broadcastMatchSnapshots(supabase, matchId);
      return true;
    }

    const { data: subs } = await supabase
      .from('submissions')
      .select('*')
      .eq('match_id', matchId)
      .eq('question_id', round.question_id)
      .eq('verdict', 'ACCEPTED');

    const acceptedByUser = new Map<string, number>();
    for (const s of subs ?? []) {
      const prev = acceptedByUser.get(s.user_id);
      if (prev === undefined || (s.solve_ms !== null && s.solve_ms < prev)) {
        acceptedByUser.set(s.user_id, s.solve_ms ?? 0);
      }
    }

    const activeParticipants = (participants ?? []).filter((p) => {
      if (p.left_at) return false;
      if (p.disconnected_at) {
        const discSec = (now.getTime() - new Date(p.disconnected_at).getTime()) / 1000;
        return discSec < DISCONNECT_GRACE_SEC;
      }
      return true;
    });

    const allActiveCorrect =
      !voided &&
      activeParticipants.length > 0 &&
      activeParticipants.every((p) => acceptedByUser.has(p.user_id));

    const roundTimeMs = (round.questions.time_limit_sec ?? 45) * 1000;

    let firstCorrectUserId: string | null = null;
    let bestSolve = Infinity;
    for (const [uid, ms] of acceptedByUser.entries()) {
      if (ms < bestSolve || (ms === bestSolve && (!firstCorrectUserId || uid < firstCorrectUserId))) {
        bestSolve = ms;
        firstCorrectUserId = uid;
      }
    }

    const reviewEnds = new Date(now.getTime() + ROUND_REVIEW_SEC * 1000);
    const { data: ok } = await supabase.rpc('advance_phase', {
      p_match_id: matchId,
      p_expected_phase: 'ROUND_SETTLING',
      p_expected_round: match.round_number,
      p_next_phase: 'ROUND_REVIEW',
      p_next_round: match.round_number,
      p_phase_ends_at: reviewEnds.toISOString(),
    });
    if (!ok) return false;

    await supabase
      .from('match_rounds')
      .update({
        closed_at: now.toISOString(),
        voided,
        speed_bonus_awarded: allActiveCorrect,
        speed_bonus_reason: voided
          ? 'Round voided due to judge timeout.'
          : allActiveCorrect
            ? null
            : 'No speed bonus: not everyone solved it.',
      })
      .eq('match_id', matchId)
      .eq('round_number', match.round_number);

    for (const p of participants ?? []) {
      const solveMs = acceptedByUser.get(p.user_id) ?? null;
      const correct = !voided && solveMs !== null;
      const basePoints = correct ? BASE_CORRECT_POINTS : 0;
      const speedBonus =
        correct && allActiveCorrect && solveMs !== null
          ? Math.max(0, Math.min(MAX_SPEED_BONUS, Math.floor(MAX_SPEED_BONUS * (1 - solveMs / roundTimeMs))))
          : 0;

      await supabase.from('round_results').upsert({
        match_id: matchId,
        round_number: match.round_number,
        user_id: p.user_id,
        correct,
        solve_ms: solveMs,
        base_points: basePoints,
        speed_bonus: speedBonus,
      });

      await supabase
        .from('match_participants')
        .update({
          score: p.score + basePoints + speedBonus,
          correct_count: p.correct_count + (correct ? 1 : 0),
          total_solve_ms: p.total_solve_ms + (correct && solveMs !== null ? solveMs : 0),
          first_correct_count: p.first_correct_count + (firstCorrectUserId === p.user_id && !voided ? 1 : 0),
        })
        .eq('match_id', matchId)
        .eq('user_id', p.user_id);
    }

    await broadcastMatchSnapshots(supabase, matchId);
    return true;
  }

  if (match.phase === 'ROUND_REVIEW') {
    if (match.round_number < totalRounds) {
      const nextRound = match.round_number + 1;
      const { data: round } = await supabase
        .from('match_rounds')
        .select('*, questions!inner(time_limit_sec)')
        .eq('match_id', matchId)
        .eq('round_number', nextRound)
        .single();

      const deadline = new Date(now.getTime() + (round?.questions?.time_limit_sec ?? 150) * 1000);
      const { data: ok } = await supabase.rpc('advance_phase', {
        p_match_id: matchId,
        p_expected_phase: 'ROUND_REVIEW',
        p_expected_round: match.round_number,
        p_next_phase: 'ROUND_ACTIVE',
        p_next_round: nextRound,
        p_phase_ends_at: deadline.toISOString(),
      });
      if (!ok) return false;

      if (isChampionship) {
        await supabase
          .from('matches')
          .update({
            championship_stage: round?.stage ?? 'FINAL',
            championship_spots: round?.spots_total ?? 1,
            sudden_death_count: 0,
          })
          .eq('id', matchId);
        await supabase
          .from('match_participants')
          .update({ championship_status: 'ACTIVE', mcq_cooldown_until: null })
          .eq('match_id', matchId)
          .eq('championship_status', 'QUALIFIED');
      }

      await supabase
        .from('match_rounds')
        .update({ started_at: now.toISOString(), deadline_at: deadline.toISOString() })
        .eq('match_id', matchId)
        .eq('round_number', nextRound);

      await broadcastMatchSnapshots(supabase, matchId);
      return true;
    } else {
      const { data: ok } = await supabase.rpc('advance_phase', {
        p_match_id: matchId,
        p_expected_phase: 'ROUND_REVIEW',
        p_expected_round: match.round_number,
        p_next_phase: 'MATCH_COMPLETE',
        p_next_round: match.round_number,
        p_phase_ends_at: null,
      });
      if (!ok) return false;

      const { data: participants } = await supabase
        .from('match_participants')
        .select('*')
        .eq('match_id', matchId);

      const sorted = [...(participants ?? [])].sort((a, b) => {
        if (b.score !== a.score) return b.score - a.score;
        if (b.correct_count !== a.correct_count) return b.correct_count - a.correct_count;
        if (a.total_solve_ms !== b.total_solve_ms) return a.total_solve_ms - b.total_solve_ms;
        if (b.first_correct_count !== a.first_correct_count) return b.first_correct_count - a.first_correct_count;
        return a.user_id.localeCompare(b.user_id);
      });

      for (let i = 0; i < sorted.length; i++) {
        await supabase
          .from('match_participants')
          .update({ final_position: i + 1 })
          .eq('match_id', matchId)
          .eq('user_id', sorted[i].user_id);
      }

      if (sorted[0]) {
        await supabase.rpc('award_match_win_xp', {
          p_match_id: matchId,
          p_winner_user_id: sorted[0].user_id,
        });
      }

      const nextExpiry = new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString();
      await supabase
        .from('rooms')
        .update({ status: 'WAITING', expires_at: nextExpiry })
        .eq('id', match.room_id);
      await supabase
        .from('room_players')
        .update({ ready: false })
        .eq('room_id', match.room_id);
      await broadcastMatchSnapshots(supabase, matchId);
      return true;
    }
  }

  return false;
}
