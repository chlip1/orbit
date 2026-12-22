(() => {
  const P = {
    day: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/>',
    crew: '<circle cx="9" cy="8.5" r="3.2"/><path d="M3.5 19c.6-3.1 2.8-5 5.5-5s4.9 1.9 5.5 5"/><path d="M15.5 5.6a3 3 0 0 1 0 5.8M17.6 14.3c1.6.7 2.6 2.3 2.9 4.7"/>',
    games: '<rect x="3.5" y="3.5" width="17" height="17" rx="4.5"/><circle cx="8.5" cy="8.5" r="1.1" fill="currentColor" stroke="none"/><circle cx="15.5" cy="15.5" r="1.1" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.1" fill="currentColor" stroke="none"/>',
    you: '<circle cx="12" cy="8.2" r="3.7"/><path d="M4.8 20c.9-3.7 3.7-6 7.2-6s6.3 2.3 7.2 6"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    check: '<path d="M5 12.5l4.2 4.2L19 7"/>',
    right: '<path d="M9.5 5.5L16 12l-6.5 6.5"/>',
    left: '<path d="M14.5 5.5L8 12l6.5 6.5"/>',
    down: '<path d="M6 9.5l6 6 6-6"/>',
    x: '<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>',
    flame: '<path d="M12 21c-3.6 0-6-2.4-6-5.6 0-2.6 1.6-4.4 3-5.8.3 1.6 1 2.6 2 3.1-.3-3.4 1.3-6.4 4-8.2-.2 2.5.6 4.2 1.8 5.7 1.1 1.4 2.2 2.9 2.2 5.1C19 18.6 16 21 12 21z"/>',
    clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
    calendar: '<rect x="3.5" y="5" width="17" height="15.5" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
    note: '<path d="M6 3.5h8.5L19 8v12.5H6z"/><path d="M14 3.5V8.5h5M9 13h7M9 16.5h5"/>',
    bell: '<path d="M6.5 16.5V11a5.5 5.5 0 0 1 11 0v5.5l1.5 2H5z"/><path d="M10 21h4"/>',
    moon: '<path d="M19.5 14.5A8 8 0 0 1 9.5 4.5a8 8 0 1 0 10 10z"/>',
    sun: '<circle cx="12" cy="12" r="3.5"/><path d="M12 3v1.5M12 19.5V21M3 12h1.5M19.5 12H21M5.6 5.6l1 1M17.4 17.4l1 1M5.6 18.4l1-1M17.4 6.6l1-1"/>',
    logout: '<path d="M14 4.5H6.5v15H14M10.5 12H20M16.5 8.5L20 12l-3.5 3.5"/>',
    sliders: '<path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/>',
    receipt: '<path d="M6 3.5h12v17l-2.5-1.5-2 1.5-1.5-1.5-1.5 1.5-2-1.5L6 20.5z"/><path d="M9 8.5h6M9 12h6M9 15.5h3"/>',
    car: '<path d="M4 16.5v-4l2-5h12l2 5v4z"/><path d="M4 12.5h16"/><circle cx="7.5" cy="16.5" r="1.8"/><circle cx="16.5" cy="16.5" r="1.8"/>',
    bed: '<path d="M3 18.5V6M3 14h18v4.5M21 14v-2.5A3.5 3.5 0 0 0 17.5 8H11v6"/><circle cx="7" cy="10.5" r="1.8"/>',
    cart: '<path d="M3 4h2.5l2.2 11h10.8L20.5 8H7"/><circle cx="9" cy="19" r="1.4"/><circle cx="17" cy="19" r="1.4"/>',
    food: '<path d="M7 3v7.5a2.5 2.5 0 0 0 5 0V3M9.5 3v18M17 21V3c-2 1-3 3.5-3 6.5V13h3"/>',
    mountain: '<path d="M2.5 19.5L9 8l4 6.5 2.5-3.5 6 8z"/><path d="M7.4 10.8l1.6 1 1.4-1"/>',
    arrow: '<path d="M4.5 12h15M14 6.5l5.5 5.5-5.5 5.5"/>',
    search: '<circle cx="10.5" cy="10.5" r="6"/><path d="M15 15l5 5"/>',
    offline: '<path d="M3 3l18 18M8.5 16a5 5 0 0 1 7 0M5 12.5a10 10 0 0 1 4.2-2.3M19 12.5a10 10 0 0 0-3.7-2.2M2 9a14.5 14.5 0 0 1 5.3-3M22 9a14.5 14.5 0 0 0-9-3.9"/><circle cx="12" cy="19.5" r=".9" fill="currentColor" stroke="none"/>',
    chart: '<path d="M4 20V4M4 20h16"/><path d="M8 16v-4M12 16V8M16 16v-6"/>',
    dumbbell: '<path d="M6.5 7v10M17.5 7v10M3.5 9.5v5M20.5 9.5v5M6.5 12h11"/>',
    share: '<path d="M12 3.5v11M7.5 8L12 3.5 16.5 8M5 12.5v7h14v-7"/>',
    spin: '<path d="M20 12a8 8 0 1 1-2.3-5.6"/><path d="M20 4v4.5h-4.5"/>',
    coffee: '<path d="M4.5 9h12v5a5 5 0 0 1-5 5h-2a5 5 0 0 1-5-5z"/><path d="M16.5 10.5h1.5a2.5 2.5 0 0 1 0 5h-1.7M8 3.5c0 1.5 1 1.5 1 3M12 3.5c0 1.5 1 1.5 1 3"/>',
    cloud: '<path d="M7 18.5a4.5 4.5 0 0 1-.6-9 6 6 0 0 1 11.4 1.8A3.6 3.6 0 0 1 17.5 18.5z"/>',
    dots: '<circle cx="6" cy="12" r="1.3" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.3" fill="currentColor" stroke="none"/><circle cx="18" cy="12" r="1.3" fill="currentColor" stroke="none"/>',
  };

  window.icon = (name, cls = "") =>
    `<svg class="ic ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[name] ?? ""}</svg>`;

  window.mark = (cls = "") => `<svg class="mark ${cls}" viewBox="0 0 64 64" aria-hidden="true">
  <g transform="rotate(-18 32 32)"><path class="mark-ring mark-back" d="M4 32A28 9 0 0 1 60 32" pathLength="100"/></g>
  <circle class="mark-planet" cx="32" cy="32" r="15"/>
  <g transform="rotate(-18 32 32)">
    <path class="mark-cut" d="M60 32A28 9 0 0 1 4 32"/>
    <path class="mark-ring mark-front" d="M60 32A28 9 0 0 1 4 32" pathLength="100"/>
    ${cls.includes("intro-mark") ? `<circle class="mark-moon" cx="0" cy="0" r="4.2"><animateMotion dur="0.8s" begin="indefinite" fill="freeze" calcMode="spline" keyPoints="0.5;1" keyTimes="0;1" keySplines=".2 .8 .2 1" path="M18 39.8A28 9 0 0 1 46 24.2A28 9 0 0 1 18 39.8"/></circle>` : `<circle class="mark-moon" cx="18" cy="39.8" r="4.2"/>`}
  </g>
</svg>`;
})();
