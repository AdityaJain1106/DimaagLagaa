export function PixelBackdrop() {
  return (
    <div
      className="pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-canvas"
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 160 90"
        shapeRendering="crispEdges"
        preserveAspectRatio="xMidYMax slice"
        className="w-full h-full block"
      >
        {/* Night sky */}
        <rect x="0" y="0" width="160" height="90" fill="#1a0b2e" />

        {/* Sparse pixel stars */}
        <rect x="18" y="10" width="1" height="1" fill="#e8e0f0" opacity="0.35" />
        <rect x="44" y="6" width="1" height="1" fill="#e8e0f0" opacity="0.55" />
        <rect x="76" y="8" width="1" height="1" fill="#ffbe0b" opacity="0.7" />
        <rect x="111" y="9" width="1" height="1" fill="#4deeea" opacity="0.7" />
        <rect x="146" y="13" width="1" height="1" fill="#e8e0f0" opacity="0.55" />
        <rect x="30" y="25" width="1" height="1" fill="#4deeea" opacity="0.45" />
        <rect x="59" y="15" width="1" height="1" fill="#e8e0f0" opacity="0.5" />
        <rect x="94" y="17" width="1" height="1" fill="#e8e0f0" opacity="0.5" />
        <rect x="129" y="19" width="1" height="1" fill="#e8e0f0" opacity="0.5" />
        <rect x="6" y="31" width="1" height="1" fill="#e8e0f0" opacity="0.45" />
        <rect x="36" y="32" width="1" height="1" fill="#e8e0f0" opacity="0.45" />
        <rect x="86" y="24" width="1" height="1" fill="#e8e0f0" opacity="0.45" />
        <rect x="120" y="33" width="1" height="1" fill="#4deeea" opacity="0.55" />

        {/* Solid pixel full moon (positioned cleanly below sticky header) */}
        <path
          d="M134 25h4v1h2v1h1v4h-1v1h-2v1h-4v-1h-1v-6h1v-1z"
          fill="#ffbe0b"
        />

        {/* Distant mountain range */}
        <polygon
          points="0,60 12,50 25,38 35,46 44,52 54,48 64,40 75,50 86,54 97,46 108,39 119,49 130,52 142,44 151,37 160,44 160,70 0,70"
          fill="#231540"
        />

        {/* Stepped pixel ridge highlights */}
        <path
          d="M24 38h4v2h2v2h2v2h2v2h2v2h-3v-2h-2v-2h-2v-2h-2v-2h-3v-2z"
          fill="#5b3e84"
        />
        <path
          d="M63 40h4v2h2v2h2v2h2v2h2v2h-3v-2h-2v-2h-2v-2h-2v-2h-3v-2z"
          fill="#5b3e84"
        />
        <path
          d="M106 39h4v2h2v2h2v2h2v2h2v2h-3v-2h-2v-2h-2v-2h-2v-2h-3v-2z"
          fill="#5b3e84"
        />
        <path
          d="M148 37h4v2h2v2h2v2h2v2h2v2h-3v-2h-2v-2h-2v-2h-2v-2h-3v-2z"
          fill="#5b3e84"
        />

        {/* Foreground dark shores */}
        <polygon points="0,57 18,58 34,63 48,66 52,70 0,70" fill="#0d0618" />
        <polygon points="98,70 104,66 122,63 140,60 160,56 160,70" fill="#0d0618" />

        {/* Left pine silhouettes */}
        <polygon points="6,49 2,57 10,57" fill="#090412" />
        <rect x="5" y="57" width="2" height="2" fill="#090412" />
        <polygon points="15,53 11,60 19,60" fill="#090412" />
        <rect x="14" y="60" width="2" height="2" fill="#090412" />
        <polygon points="24,56 21,62 27,62" fill="#090412" />
        <polygon points="34,59 31,65 37,65" fill="#090412" />

        {/* Right pine silhouettes */}
        <polygon points="122,58 119,64 125,64" fill="#090412" />
        <polygon points="136,53 132,61 140,61" fill="#090412" />
        <polygon points="150,47 145,57 155,57" fill="#090412" />

        {/* Lake & cyan horizon line */}
        <rect x="0" y="70" width="160" height="20" fill="#0a0414" />
        <rect x="0" y="70" width="160" height="1" fill="#4deeea" opacity="0.55" />

        {/* Water ripples */}
        <rect x="14" y="73" width="18" height="1" fill="#4deeea" opacity="0.28" />
        <rect x="52" y="75" width="24" height="1" fill="#4deeea" opacity="0.24" />
        <rect x="88" y="73" width="16" height="1" fill="#4deeea" opacity="0.26" />
        <rect x="110" y="77" width="22" height="1" fill="#4deeea" opacity="0.25" />
        <rect x="30" y="78" width="20" height="1" fill="#4deeea" opacity="0.24" />
        <rect x="70" y="81" width="28" height="1" fill="#4deeea" opacity="0.22" />
        <rect x="8" y="84" width="14" height="1" fill="#4deeea" opacity="0.25" />
        <rect x="46" y="86" width="18" height="1" fill="#4deeea" opacity="0.22" />
        <rect x="96" y="85" width="20" height="1" fill="#4deeea" opacity="0.24" />

        {/* Moon reflection on water */}
        <rect x="134" y="72" width="6" height="1" fill="#ffbe0b" opacity="0.4" />
        <rect x="133" y="74" width="8" height="1" fill="#ffbe0b" opacity="0.32" />
        <rect x="134" y="76" width="6" height="1" fill="#ffbe0b" opacity="0.28" />
        <rect x="135" y="79" width="4" height="1" fill="#ffbe0b" opacity="0.24" />
        <rect x="136" y="82" width="2" height="1" fill="#ffbe0b" opacity="0.2" />
      </svg>
    </div>
  );
}
