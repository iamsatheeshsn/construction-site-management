/* Icons and illustrations (inline SVG, no external images, so everything works offline). */
(function (root) {
  'use strict';
  const P = {
    home: 'M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z',
    sites: 'M4 21V5a1 1 0 0 1 1-1h9a1 1 0 0 1 1 1v16M15 9h4a1 1 0 0 1 1 1v11M2 21h20M8 8h3M8 12h3M8 16h3',
    plus: 'M12 5v14M5 12h14',
    reports: 'M5 3h10l4 4v14H5zM9 17v-3M12 17v-6M15 17v-4',
    more: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z',
    bell: 'M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9M10.3 21a1.94 1.94 0 0 0 3.4 0',
    menu: 'M4 6h16M4 12h16M4 18h16',
    back: 'M19 12H5M12 19l-7-7 7-7',
    search: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM20.5 20.5 16 16',
    download: 'M12 3v12M7 10l5 5 5-5M5 21h14',
    calendar: 'M4 5h16v16H4zM16 3v4M8 3v4M4 10h16',
    wallet: 'M3 7a2 2 0 0 1 2-2h12v4M3 7v11a2 2 0 0 0 2 2h15V9H5a2 2 0 0 1-2-2zM16 14.5h.01',
    pie: 'M21 12A9 9 0 1 1 12 3v9zM15 3.5A9 9 0 0 1 20.5 9H15z',
    cart: 'M3 4h2l2.4 11.2a1 1 0 0 0 1 .8h9.2a1 1 0 0 0 1-.8L20 8H6M9 20h.01M18 20h.01',
    receipt: 'M6 2h9l5 5v15H6zM14 2v6h6M9 13h6M9 17h6',
    rupee: 'M7 4h11M7 9h11M10 4c5.5 0 5.5 10 0 10H8l8 7',
    users: 'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75',
    check: 'M20 6 9 17l-5-5',
    clock: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7v5l3 2',
    truck: 'M2 6h12v10H2zM14 10h4l3 3v3h-7M6 19.5a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM17 19.5a2 2 0 1 0 0-4 2 2 0 0 0 0 4z',
    wrench: 'M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.6 2.6-2.4-.6-.6-2.4z',
    box: 'M21 8 12 3 3 8v8l9 5 9-5zM3 8l9 5 9-5M12 13v8',
    chevron: 'M9 6l6 6-6 6',
    chevDown: 'M6 9l6 6 6-6',
    edit: 'M4 20h4L19 9l-4-4L4 16zM14 6l4 4',
    phone: 'M22 16.9v3a2 2 0 0 1-2.2 2A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2z',
    pin: 'M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11zM12 12.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z',
    x: 'M18 6 6 18M6 6l12 12',
    camera: 'M4 8h3l2-3h6l2 3h3v12H4zM12 17a4 4 0 1 0 0-8 4 4 0 0 0 0 8z',
    cloudOff: 'M3 3l18 18M8 18H7a5 5 0 0 1-1.6-9.7M10 5.3A6 6 0 0 1 18 9a4.5 4.5 0 0 1 2.5 7.6',
    cloud: 'M7 18a5 5 0 0 1-.7-9.95A6 6 0 0 1 18 9a4.5 4.5 0 0 1-.5 9z',
    cloudCheck: 'M7 18a5 5 0 0 1-.7-9.95A6 6 0 0 1 18 9a4.5 4.5 0 0 1-.5 9zM9 13l2 2 4-4',
    refresh: 'M21 12a9 9 0 0 1-15.5 6.2M3 12A9 9 0 0 1 18.5 5.8M19 2v4h-4M5 22v-4h4',
    sliders: 'M4 6h9M17 6h3M4 12h3M11 12h9M4 18h11M19 18h1M15 4v4M9 10v4M17 16v4',
    globe: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM3 12h18M12 3c2.5 2.5 3.8 5.5 3.8 9s-1.3 6.5-3.8 9c-2.5-2.5-3.8-5.5-3.8-9S9.5 5.5 12 3z',
    user: 'M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z',
    barchart: 'M4 20h16M7 16v-5M12 16V7M17 16v-8',
    trophy: 'M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0zM7 6H4v2a3 3 0 0 0 3 3M17 6h3v2a3 3 0 0 1-3 3',
    up: 'M12 19V5M5 12l7-7 7 7',
    share: 'M4 12v7a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7M16 6l-4-4-4 4M12 2v13',
    trash: 'M3 6h18M8 6V4h8v2M6 6l1 15h10l1-15M10 11v6M14 11v6',
    down: 'M12 5v14M19 12l-7 7-7-7',
    alert: 'M12 3 2 20h20zM12 10v4M12 17h.01',
    crane: 'M6 21V3M3 21h6M3 7h18M6 3l12 4M17 7v5M15 12h4v4h-4z',
    pause: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M10 9v6M14 9v6',
    houseCheck: 'M3 11l9-7 9 7M5 9.500V20h14V9.500M9 14l2 2 4-4',
    hardhat: 'M2 18h20M4 18v-3a8 8 0 0 1 16 0v3M10 7V5h4v2M10 7v5M14 7v5',
    layers: 'M12 2 2 7l10 5 10-5zM2 17l10 5 10-5M2 12l10 5 10-5',
    eye: 'M2 12s3.600-7 10-7 10 7 10 7-3.600 7-10 7S2 12 2 12zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z',
    finger: 'M12 11v3a14 14 0 0 1-1.6 6.5M8.2 19.5A11 11 0 0 0 9 15v-4a3 3 0 0 1 6 0v3a17 17 0 0 1-1 6M5.6 16.5c.3-1.200.400-2.300.400-3.500v-2a6 6 0 0 1 12 0v2c0 1.500-.1 3-.400 4.500M3.500 9A9 9 0 0 1 17 4.500M19.600 6.500A9 9 0 0 1 21 11v2',
    key: 'M15 3a6 6 0 1 0-5.200 9L3 18.800V21h3v-2h2v-2h2l2.200-2.200A6 6 0 0 0 15 3zM16.500 7.500h.01',
    lock: 'M5 11h14v10H5zM8 11V7a4 4 0 0 1 8 0v4',
    file: 'M6 2h9l5 5v15H6zM14 2v6h6',
    sheet: 'M6 2h9l5 5v15H6zM14 2v6h6M9 12h8M9 16h8M12 10v9',
    trend: 'M3 17l6-6 4 4 8-8M15 7h6v6',
    logout: 'M9 21H5V3h4M16 17l5-5-5-5M21 12H9',
    install: 'M12 3v12M7 10l5 5 5-5M4 15v5h16v-5',
    info: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 8h.01M11 12h1v5h1',
    bag: 'M9 3h6l-2 4h-2zM7.5 8.5C5.5 10.5 4 13.5 4 16a5 5 0 0 0 5 5h6a5 5 0 0 0 5-5c0-2.5-1.5-5.5-3.5-7.5zM10 13h4M10 16h4M12 11v7',
    target: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z',
    printer: 'M6 9V3h12v6M6 18H4v-7h16v7h-2M7 14h10v7H7z',
    split: 'M12 3v6M12 9l-6 6v6M12 9l6 6v6',
    image: 'M4 5h16v14H4zM8 11a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM20 16l-5-5-8 8',
  };
  function icon(name, size = 22, cls = '') {
    return `<svg class="ic ${cls}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${P[name] || P.box}"/></svg>`;
  }

  const SKIES = [
    ['#FBC58A', '#F59E6B', '#6A86C9'], // evening
    ['#8EC5FF', '#B9DCFF', '#E8F4FF'], // day
    ['#F7B267', '#F4845F', '#7A5C9E'], // sunset
    ['#A5D8FF', '#C9E8FF', '#F0F8FF'], // morning
  ];
  let uid = 0;
  function house(variant = 0, { building = false, w = 400, h = 220 } = {}) {
    const id = 'h' + (++uid);
    const [a, b, c] = SKIES[variant % SKIES.length];
    const wall = ['#F7F3EC', '#FFFFFF', '#F3EEE6', '#FBFAF7'][variant % 4];
    const accent = ['#7A4E2D', '#4B5563', '#8A5A3B', '#374151'][variant % 4];
    const palm = (x, s, flip) => `<g transform="translate(${x} 0) scale(${flip ? -1 : 1} 1)">
      <path d="M0 200 C ${4 * s} ${150} ${-2 * s} ${110} ${6 * s} ${70}" stroke="#6B4F2A" stroke-width="${5 * s}" fill="none" stroke-linecap="round"/>
      <g fill="#2E7D32"><path d="M${6 * s} 70 q ${-30 * s} -14 ${-52 * s} 10 q ${26 * s} -8 ${52 * s} -10z"/><path d="M${6 * s} 70 q ${28 * s} -22 ${58 * s} -4 q ${-30 * s} -6 ${-58 * s} 4z"/>
      <path d="M${6 * s} 70 q ${-8 * s} -32 ${-34 * s} -38 q ${22 * s} 6 ${34 * s} 38z"/><path d="M${6 * s} 70 q ${14 * s} -34 ${40 * s} -34 q ${-24 * s} 8 ${-40 * s} 34z"/>
      <path d="M${6 * s} 70 q ${-36 * s} 6 ${-50 * s} 36 q ${18 * s} -26 ${50 * s} -36z" fill="#388E3C"/><path d="M${6 * s} 70 q ${34 * s} 4 ${50 * s} 34 q ${-20 * s} -24 ${-50 * s} -34z" fill="#388E3C"/></g></g>`;
    const win = (x, y, ww, hh) => `<rect x="${x}" y="${y}" width="${ww}" height="${hh}" rx="1.5" fill="url(#${id}g)" stroke="${accent}" stroke-width="1.5"/>`;
    const scaffold = building ? `<g stroke="#B7791F" stroke-width="2.2" opacity=".95">
      <path d="M286 58v126M306 58v126M286 80h20M286 104h20M286 128h20M286 152h20M286 80l20 24M286 128l20 24" fill="none"/></g>
      <g stroke="#E0A526" stroke-width="3" fill="none"><path d="M336 22v160"/><path d="M300 26h88"/><path d="M336 30l-30 -4M336 40l40 -14"/></g>
      <path d="M372 26v26" stroke="#555" stroke-width="1.5"/><rect x="366" y="52" width="12" height="9" fill="#9CA3AF"/>` : '';
    return `<svg viewBox="0 0 400 220" width="${w}" height="${h}" preserveAspectRatio="xMidYMid slice" role="img" aria-label="House illustration">
      <defs><linearGradient id="${id}s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${c}"/><stop offset=".6" stop-color="${b}"/><stop offset="1" stop-color="${a}"/></linearGradient>
      <linearGradient id="${id}g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFE7A3"/><stop offset="1" stop-color="#F6B94A"/></linearGradient></defs>
      <rect width="400" height="220" fill="url(#${id}s)"/>
      <circle cx="${70 + variant * 60}" cy="48" r="16" fill="#FFF5D6" opacity=".8"/>
      <path d="M0 176 C 80 160 160 170 220 166 S 360 158 400 168 V220 H0z" fill="#4C9A3A"/>
      <path d="M0 196 C 90 186 200 192 400 184 V220 H0z" fill="#3E8530"/>
      ${palm(40, 1, false)}${palm(372, 0.85, true)}
      <g>
        <rect x="96" y="112" width="200" height="74" fill="${wall}"/>
        <rect x="128" y="62" width="150" height="54" fill="${wall}"/>
        <path d="M120 64 L203 30 L286 64z" fill="${accent}"/>
        <rect x="118" y="60" width="172" height="7" fill="#2B2F36"/>
        <rect x="88" y="108" width="216" height="7" fill="#2B2F36"/>
        ${win(140, 74, 40, 30)}${win(192, 74, 22, 30)}${win(226, 74, 40, 30)}
        <rect x="128" y="104" width="150" height="4" fill="#BFD7EA" opacity=".9"/>
        ${win(108, 128, 46, 34)}${win(236, 128, 46, 34)}
        <rect x="174" y="128" width="40" height="58" rx="2" fill="${accent}"/><circle cx="206" cy="158" r="2" fill="#F6B94A"/>
        <rect x="90" y="184" width="214" height="6" fill="#D6D3CB"/>
      </g>
      ${scaffold}
    </svg>`;
  }

  // real photographs (Wikimedia Commons, see credits.js); drawings remain the fallback
  const PHOTO_MATS = ['cement', 'msand', 'psand', 'm20', 'm40', 'steel', 'bricks', 'blocks', 'tiles', 'wood'];
  const sitePhoto = (p, opts = {}) => house(p ? p.hue || 0 : 0, opts);
  function splashPhoto() {
    return `<img class="photo" src="img/splash.jpg" alt="A finished Kerala-style house" decoding="async">`;
  }

  // material thumbnails (64x64)
  function material(group, id) {
    if (PHOTO_MATS.includes(id)) return `<img class="mat-photo" src="img/mat-${id}.jpg" width="56" height="56" alt="" loading="lazy" decoding="async">`;
    const box = (inner, bg) => `<svg viewBox="0 0 64 64" width="56" height="56" aria-hidden="true"><rect width="64" height="64" rx="14" fill="${bg}"/>${inner}</svg>`;
    switch (group) {
      case 'Cement': return box(`<g stroke="#B49A6A" stroke-width="1"><rect x="10" y="34" width="22" height="14" rx="4" fill="#E2CDA2"/><rect x="32" y="34" width="22" height="14" rx="4" fill="#D8C08F"/><rect x="20" y="21" width="24" height="14" rx="4" fill="#EAD7AE"/><rect x="14" y="47" width="36" height="6" rx="3" fill="#CDB383"/></g><text x="32" y="31" font-size="6" text-anchor="middle" fill="#7A5A28" font-weight="700">OPC</text>`, '#FFF4E0');
      case 'Sand': return box(`<path d="M6 50 C 18 24 46 24 58 50z" fill="${id === 'psand' ? '#EBD5A4' : '#D2A867'}"/><g fill="${id === 'psand' ? '#D9BE86' : '#B98C4C'}"><circle cx="24" cy="42" r="1.2"/><circle cx="32" cy="36" r="1.2"/><circle cx="40" cy="44" r="1.2"/><circle cx="30" cy="46" r="1"/><circle cx="37" cy="39" r="1"/></g>`, '#FFF7EA');
      case 'Metal': return box(`<g fill="#8B9099" stroke="#6B7078" stroke-width=".8"><circle cx="18" cy="46" r="6"/><circle cx="29" cy="43" r="7"/><circle cx="42" cy="46" r="6.5"/><circle cx="24" cy="35" r="5.5"/><circle cx="36" cy="33" r="6"/><circle cx="50" cy="48" r="4"/><circle cx="30" cy="26" r="4.5"/></g>`, '#EEF1F5');
      case 'Steel': return box(`<g stroke-linecap="round"><path d="M8 22 56 30" stroke="#5B6573" stroke-width="5"/><path d="M8 30 56 38" stroke="#6E7887" stroke-width="5"/><path d="M8 38 56 46" stroke="#5B6573" stroke-width="5"/><path d="M8 46 56 54" stroke="#7C8796" stroke-width="5"/></g><g stroke="#3F4752" stroke-width=".8" opacity=".6"><path d="M16 21l-1 4M26 23l-1 4M36 25l-1 4M46 27l-1 4"/></g>`, '#ECEFF4');
      case 'Bricks': return id === 'blocks'
        ? box(`<g fill="#A8ADB5" stroke="#7D838C" stroke-width="1"><rect x="8" y="38" width="24" height="12"/><rect x="32" y="38" width="24" height="12"/><rect x="20" y="26" width="24" height="12"/><rect x="14" y="14" width="0" height="0"/></g>`, '#EEF0F3')
        : box(`<g fill="#C9552E" stroke="#8E3518" stroke-width="1"><rect x="8" y="40" width="16" height="8"/><rect x="24" y="40" width="16" height="8"/><rect x="40" y="40" width="16" height="8"/><rect x="16" y="32" width="16" height="8"/><rect x="32" y="32" width="16" height="8"/><rect x="24" y="24" width="16" height="8"/></g>`, '#FDEDE6');
      case 'Tiles': return box(`<g stroke="#C9BFAE" stroke-width="1"><rect x="12" y="12" width="19" height="19" fill="#F4EFE6"/><rect x="33" y="12" width="19" height="19" fill="#E9E1D2"/><rect x="12" y="33" width="19" height="19" fill="#E9E1D2"/><rect x="33" y="33" width="19" height="19" fill="#F4EFE6"/></g>`, '#F7F4EE');
      case 'Wood': return box(`<g><circle cx="22" cy="40" r="9" fill="#B07A43" stroke="#7A4E25" stroke-width="1.5"/><circle cx="22" cy="40" r="4" fill="none" stroke="#7A4E25"/><circle cx="42" cy="40" r="9" fill="#C08A52" stroke="#7A4E25" stroke-width="1.5"/><circle cx="42" cy="40" r="4" fill="none" stroke="#7A4E25"/><circle cx="32" cy="24" r="9" fill="#B07A43" stroke="#7A4E25" stroke-width="1.5"/><circle cx="32" cy="24" r="4" fill="none" stroke="#7A4E25"/></g>`, '#FBF1E6');
      default: return box('', '#EEF2FA');
    }
  }

  // the logo tile; each copy gets its own gradient ids, so a hidden copy cannot blank the others
  let logoN = 0;
  function logo(size = 96) {
    const i = `lg${++logoN}`;
    return `<svg class="logo" viewBox="0 0 512 512" width="${size}" height="${size}" aria-hidden="true"><defs><linearGradient id="${i}bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2BC471"/><stop offset=".55" stop-color="#0F8F4F"/><stop offset="1" stop-color="#06512F"/></linearGradient><linearGradient id="${i}wh" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFFFFF"/><stop offset="1" stop-color="#CFF7DE"/></linearGradient><linearGradient id="${i}am" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="#FFAE1A"/><stop offset="1" stop-color="#FFE25E"/></linearGradient></defs><rect width="512" height="512" rx="118" fill="url(#${i}bg)"/><path d="M414 238 L278 116 Q256 97 234 116 L118 220 Q102 235 102 256 V330 C102 398 164 414 220 386 C288 350 334 320 414 344" fill="none" stroke="url(#${i}wh)" stroke-width="46" stroke-linecap="round" stroke-linejoin="round"/><g fill="url(#${i}am)"><rect x="203" y="208" width="49" height="49" rx="11"/><rect x="262" y="208" width="49" height="49" rx="11"/><rect x="203" y="267" width="49" height="49" rx="11"/></g><rect x="262" y="267" width="49" height="49" rx="11" fill="#A6EE4E"/></svg>`;
  }

  const AV_COLORS = ['#2F6BFF', '#0E9F6E', '#D97706', '#7C3AED', '#DB2777', '#0891B2', '#B45309', '#4F46E5'];
  function avatar(name, size = 44) {
    const initials = name.replace(/^(Dr\.|Mr\.|Mrs\.)\s*/, '').split(/\s+/).map((s) => s[0]).filter((c) => /[A-Za-z]/.test(c)).slice(0, 2).join('').toUpperCase();
    let h = 0; for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    const c = AV_COLORS[h % AV_COLORS.length];
    return `<span class="avatar" style="width:${size}px;height:${size}px;background:${c};font-size:${Math.round(size * 0.38)}px" aria-hidden="true">${initials}</span>`;
  }

  // illustrated portrait avatars (drawn, not photos of real people)
  const SKIN = [['#C68642', '#A96F35'], ['#A86B3C', '#8C5630'], ['#8D5524', '#74451C'], ['#B97A4A', '#9C643A'], ['#D19A66', '#B37F50']];
  const SHIRT = ['#2F6BFF', '#0E9F6E', '#D97706', '#7C3AED', '#0891B2', '#475569', '#B45309', '#DB2777'];
  const BGS = [['#E4ECFF', '#C9D8FF'], ['#E3F7D9', '#C5ECB2'], ['#FFF0DB', '#FFDDB0'], ['#EFE6FF', '#DCCBFF'], ['#DDF4F7', '#BCE7EE']];
  const HAIR = [
    'M19 26C19 14 26 11 32 11C40 11 46 15 45 27C43 21 38 18 32 18C26 18 21 21 19 26Z',
    'M18 27C17 13 27 9 34 10C42 11 47 17 45 28C44 22 40 19 35 19L30 16C27 19 22 21 18 27Z',
    'M20 23C22 14 28 12 32 12C38 12 43 15 44 23C40 18 36 17 32 17C28 17 24 18 20 23Z',
    'M19 27C17 20 19 13 25 12C27 9 31 9 33 10C36 8 41 10 42 13C46 15 47 21 45 27C43 22 39 19 32 19C26 19 21 22 19 27Z',
  ];
  const FEMALE = /\b(Anitha|Lakshmi|Priya|Sreeja|Divya|Meera|Asha|Bindu|Sindhu|Reshma)\b/;
  function face(name, size = 44) {
    let h = 0; for (const ch of name) h = (h * 33 + ch.charCodeAt(0)) >>> 0;
    const pick = (arr, salt) => arr[((h >>> salt) ^ (h % 97)) % arr.length];
    const [sk, skd] = pick(SKIN, 3); const sh = pick(SHIRT, 7); const [b1, b2] = pick(BGS, 11);
    const fem = FEMALE.test(name); const id = 'fg' + h.toString(36);
    const hairC = '#17171C';
    const beard = !fem && (h % 5 === 0); const stache = !fem && (h % 4 !== 3);
    const parts = [
      `<defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${b1}"/><stop offset="1" stop-color="${b2}"/></linearGradient><clipPath id="${id}c"><circle cx="32" cy="32" r="32"/></clipPath></defs>`,
      `<circle cx="32" cy="32" r="32" fill="url(#${id})"/>`,
      `<g clip-path="url(#${id}c)">`,
      fem ? `<path d="M16 31C14 14 23 8 32 8C42 8 50 14 48 31L49 48C45 50 41 48 39 46H25C23 48 19 50 15 48Z" fill="${hairC}"/>` : '',
      `<path d="M7 66C9 51 19 45 32 45C45 45 55 51 57 66Z" fill="${sh}"/>`,
      `<path d="M7 66C9 51 19 45 32 45C45 45 55 51 57 66Z" fill="#fff" opacity=".08"/>`,
      `<rect x="27" y="35" width="10" height="12" rx="4" fill="${skd}"/>`,
      fem ? '' : `<path d="M25.5 45.5L32 53L38.5 45.5Z" fill="${skd}"/><path d="M24 45.5L29 51L32 47L35 51L40 45.5" fill="none" stroke="#fff" stroke-opacity=".55" stroke-width="1.4"/>`,
      `<circle cx="19.2" cy="29.5" r="3.4" fill="${skd}"/><circle cx="44.8" cy="29.5" r="3.4" fill="${skd}"/>`,
      `<ellipse cx="32" cy="28.5" rx="12.8" ry="14.6" fill="${sk}"/>`,
      `<ellipse cx="27.5" cy="23" rx="5" ry="3" fill="#fff" opacity=".12"/>`,
      fem ? `<path d="M19 27C20 16 27 12 33 12C40 12 45 17 45 26C40 20 33 18 27 22C24 24 21 25 19 27Z" fill="${hairC}"/><circle cx="32" cy="22.6" r="1.25" fill="#C81E3A"/><circle cx="19.2" cy="34" r="1.3" fill="#E8B23A"/><circle cx="44.8" cy="34" r="1.3" fill="#E8B23A"/>`
        : `<path d="${pick(HAIR, 5)}" fill="${hairC}"/>`,
      beard ? `<path d="M19.6 30C20 42 26 46.5 32 46.5C38 46.5 44 42 44.4 30C43 37.5 39 41.5 32 41.5C25 41.5 21 37.5 19.6 30Z" fill="${hairC}" opacity=".92"/>` : '',
      `<path d="M24.6 24.6Q27.2 23.2 29.6 24.6" stroke="${hairC}" stroke-width="1.5" fill="none" stroke-linecap="round"/><path d="M34.4 24.6Q36.8 23.2 39.4 24.6" stroke="${hairC}" stroke-width="1.5" fill="none" stroke-linecap="round"/>`,
      `<circle cx="27.2" cy="28.2" r="1.55" fill="#1E1E24"/><circle cx="36.8" cy="28.2" r="1.55" fill="#1E1E24"/>`,
      `<path d="M32 29.5Q30.4 33.6 32.6 34.2" stroke="${skd}" stroke-width="1.2" fill="none" stroke-linecap="round"/>`,
      stache ? `<path d="M26.6 37.2Q32 34.4 37.4 37.2Q32 38.8 26.6 37.2Z" fill="${hairC}"/>` : '',
      `<path d="M29 39.6Q32 41.8 35 39.6" stroke="#6E2E22" stroke-width="1.3" fill="none" stroke-linecap="round"/>`,
      `</g>`,
    ];
    return `<svg class="face" width="${size}" height="${size}" viewBox="0 0 64 64" aria-hidden="true">${parts.join('')}</svg>`;
  }

  // city skyline silhouette for the splash screen
  function skyline() {
    return `<svg class="skyline" viewBox="0 0 400 150" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
      <defs><linearGradient id="sk1" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1F7A45"/><stop offset="1" stop-color="#0B3B20"/></linearGradient>
      <linearGradient id="sw1" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#8BE33B"/><stop offset="1" stop-color="#3FAE1A"/></linearGradient></defs>
      <path fill="url(#sk1)" opacity=".9" d="M0 150V96h18V78h14v18h10V60h22v36h8V84h16V48l12-10 12 10v48h10V70h18v26h6V56h26v40h10V30h8V18h6v12h8v66h12V74h20v22h8V62l14-8 14 8v34h10V80h16v16h8V52h24v44h12V86h14v64Z"/>
      <g fill="#F6C45A" opacity=".75">${[[52, 70], [56, 82], [104, 56], [110, 68], [104, 80], [192, 40], [196, 54], [200, 70], [192, 84], [262, 70], [268, 82], [314, 62], [320, 76], [360, 62], [366, 76]].map(([x, y]) => `<rect x="${x}" y="${y}" width="3" height="4"/>`).join('')}</g>
      <path d="M-10 150C80 112 230 96 410 122V150Z" fill="#0B3B20"/>
      <path d="M-10 150C70 104 220 86 410 112" fill="none" stroke="url(#sw1)" stroke-width="9" stroke-linecap="round"/>
    </svg>`;
  }

  // iPhone-style status bar shown inside the desktop phone frame
  function statusBar() {
    return `<div class="sbar" aria-hidden="true"><b>9:41</b><span><svg width="18" height="11" viewBox="0 0 18 11"><rect x="0" y="7" width="3" height="4" rx="1" fill="currentColor"/><rect x="5" y="5" width="3" height="6" rx="1" fill="currentColor"/><rect x="10" y="2.5" width="3" height="8.5" rx="1" fill="currentColor"/><rect x="15" y="0" width="3" height="11" rx="1" fill="currentColor"/></svg>
      <svg width="16" height="11" viewBox="0 0 16 11"><path d="M8 10.5l2.4-2.6a3.4 3.4 0 0 0-4.8 0zM3.3 5.6a6.6 6.6 0 0 1 9.4 0l1.5-1.6a8.8 8.8 0 0 0-12.4 0zM.1 2.6a11 11 0 0 1 15.8 0L14.4 1A13.2 13.2 0 0 0 1.6 1z" fill="currentColor"/></svg>
      <svg width="26" height="12" viewBox="0 0 26 12"><rect x=".5" y=".5" width="22" height="11" rx="3.2" fill="none" stroke="currentColor" opacity=".45"/><rect x="2.2" y="2.2" width="18.6" height="7.6" rx="2" fill="currentColor"/><rect x="23.6" y="4" width="1.8" height="4" rx=".9" fill="currentColor" opacity=".5"/></svg></span></div>`;
  }

  root.GFX = { icon, house, material, logo, avatar, sitePhoto, splashPhoto, face, skyline, statusBar };
})(window);
