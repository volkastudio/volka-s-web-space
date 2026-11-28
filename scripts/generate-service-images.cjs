const sharp = require('sharp');
const fs = require('fs');
const path = require('path');

const outputDir = path.resolve(__dirname, '../src/assets');

const W = 960;
const H = 1200;

// Helper to wrap SVG in full dimensions with font styles
function createSvgWrapper(content) {
  return `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" fill="none" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <linearGradient id="bgGrad" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="#0c1712" />
        <stop offset="60%" stop-color="#14261e" />
        <stop offset="100%" stop-color="#09110d" />
      </linearGradient>
      <radialGradient id="mintGlow" cx="70%" cy="30%" r="50%">
        <stop offset="0%" stop-color="#6ee7b7" stop-opacity="0.18" />
        <stop offset="100%" stop-color="#6ee7b7" stop-opacity="0" />
      </radialGradient>
      <radialGradient id="goldGlow" cx="25%" cy="75%" r="45%">
        <stop offset="0%" stop-color="#c5a880" stop-opacity="0.14" />
        <stop offset="100%" stop-color="#c5a880" stop-opacity="0" />
      </radialGradient>
      <filter id="shadow" x="-10%" y="-10%" width="130%" height="130%">
        <feDropShadow dx="0" dy="16" stdDeviation="24" flood-color="#000000" flood-opacity="0.55" />
      </filter>
      <filter id="softGlow">
        <feGaussianBlur stdDeviation="8" result="blur" />
        <feMerge>
          <feMergeNode in="blur"/>
          <feMergeNode in="SourceGraphic"/>
        </feMerge>
      </filter>
    </defs>
    
    <!-- Base Background -->
    <rect width="${W}" height="${H}" fill="url(#bgGrad)" />
    <rect width="${W}" height="${H}" fill="url(#mintGlow)" />
    <rect width="${W}" height="${H}" fill="url(#goldGlow)" />
    
    <!-- Subtle Grid Overlay -->
    <g opacity="0.06" stroke="#ffffff" stroke-width="1">
      <line x1="80" y1="0" x2="80" y2="${H}" />
      <line x1="240" y1="0" x2="240" y2="${H}" />
      <line x1="480" y1="0" x2="480" y2="${H}" />
      <line x1="720" y1="0" x2="720" y2="${H}" />
      <line x1="880" y1="0" x2="880" y2="${H}" />
      <line x1="0" y1="120" x2="${W}" y2="120" />
      <line x1="0" y1="360" x2="${W}" y2="360" />
      <line x1="0" y1="600" x2="${W}" y2="600" />
      <line x1="0" y1="840" x2="${W}" y2="840" />
      <line x1="0" y1="1080" x2="${W}" y2="1080" />
    </g>

    ${content}
  </svg>`;
}

// 1. Perception - Brand Board
function perceptionSvg() {
  return createSvgWrapper(`
    <!-- Brand Board Canvas -->
    <g transform="translate(100, 140)">
      <!-- Central Brand Mat -->
      <rect x="0" y="0" width="760" height="920" rx="12" fill="#172b22" stroke="#254336" stroke-width="2" filter="url(#shadow)" />
      
      <!-- Top header line -->
      <text x="50" y="70" font-family="serif" font-size="28" font-weight="600" fill="#fcfbf9" letter-spacing="4">VOLKA STUDIO</text>
      <text x="50" y="100" font-family="sans-serif" font-size="12" font-weight="500" fill="#6ee7b7" letter-spacing="3">BRAND SYSTEM · IDENTITY DIRECTORY</text>
      <line x1="50" y1="125" x2="710" y2="125" stroke="#254336" stroke-width="1.5" />

      <!-- Business Card mockup (floating, angled) -->
      <g transform="translate(60, 160)" filter="url(#shadow)">
        <rect x="0" y="0" width="380" height="220" rx="6" fill="#fcfbf9" stroke="#e5e2d9" stroke-width="1" />
        <text x="36" y="70" font-family="serif" font-size="26" font-weight="600" fill="#14261e" letter-spacing="3">VOLKA</text>
        <text x="36" y="96" font-family="sans-serif" font-size="10" font-weight="500" fill="#66776e" letter-spacing="2">DIRECTION STRATÉGIQUE</text>
        <line x1="36" y1="120" x2="344" y2="120" stroke="#ece9e0" stroke-width="1" />
        <text x="36" y="155" font-family="monospace" font-size="10" fill="#14261e">contact@volkastudio.com</text>
        <text x="36" y="178" font-family="monospace" font-size="10" fill="#14261e">+33 1 89 71 00 00 · Paris · Abidjan</text>
      </g>

      <!-- Business Card dark variant -->
      <g transform="translate(470, 160)" filter="url(#shadow)">
        <rect x="0" y="0" width="230" height="220" rx="6" fill="#0d1813" stroke="#2d4f40" stroke-width="1.5" />
        <circle cx="115" cy="95" r="42" fill="none" stroke="#6ee7b7" stroke-width="2" />
        <text x="115" y="102" font-family="serif" font-size="24" font-weight="600" fill="#fcfbf9" text-anchor="middle">V</text>
        <text x="115" y="170" font-family="sans-serif" font-size="9" fill="#c5a880" text-anchor="middle" letter-spacing="2">SEAL OF QUALITY</text>
      </g>

      <!-- Palette Swatches Section -->
      <text x="50" y="440" font-family="sans-serif" font-size="12" font-weight="600" fill="#6ee7b7" letter-spacing="2">COLOR CODES · CHROMATIC SCALE</text>
      
      <!-- Swatch 1: Forest -->
      <g transform="translate(50, 465)">
        <rect x="0" y="0" width="120" height="150" rx="6" fill="#1a3026" stroke="#2c5241" stroke-width="1" />
        <rect x="0" y="105" width="120" height="45" rx="0" fill="#12211a" />
        <text x="12" y="124" font-family="sans-serif" font-size="10" font-weight="600" fill="#fcfbf9">FOREST</text>
        <text x="12" y="139" font-family="monospace" font-size="9" fill="#6ee7b7">#1A3026</text>
      </g>

      <!-- Swatch 2: Mint -->
      <g transform="translate(185, 465)">
        <rect x="0" y="0" width="120" height="150" rx="6" fill="#6ee7b7" />
        <rect x="0" y="105" width="120" height="45" rx="0" fill="#4ade80" />
        <text x="12" y="124" font-family="sans-serif" font-size="10" font-weight="600" fill="#0d1813">MINT</text>
        <text x="12" y="139" font-family="monospace" font-size="9" fill="#0d1813">#6EE7B7</text>
      </g>

      <!-- Swatch 3: Gold -->
      <g transform="translate(320, 465)">
        <rect x="0" y="0" width="120" height="150" rx="6" fill="#c5a880" />
        <rect x="0" y="105" width="120" height="45" rx="0" fill="#aa8d65" />
        <text x="12" y="124" font-family="sans-serif" font-size="10" font-weight="600" fill="#14261e">GOLD</text>
        <text x="12" y="139" font-family="monospace" font-size="9" fill="#14261e">#C5A880</text>
      </g>

      <!-- Swatch 4: Paper -->
      <g transform="translate(455, 465)">
        <rect x="0" y="0" width="120" height="150" rx="6" fill="#fcfbf9" stroke="#d5d0c2" stroke-width="1" />
        <rect x="0" y="105" width="120" height="45" rx="0" fill="#ece9e0" />
        <text x="12" y="124" font-family="sans-serif" font-size="10" font-weight="600" fill="#14261e">PAPER</text>
        <text x="12" y="139" font-family="monospace" font-size="9" fill="#66776e">#FCFBF9</text>
      </g>

      <!-- Swatch 5: Ivory -->
      <g transform="translate(590, 465)">
        <rect x="0" y="0" width="120" height="150" rx="6" fill="#f6f4ee" stroke="#d5d0c2" stroke-width="1" />
        <rect x="0" y="105" width="120" height="45" rx="0" fill="#e5e1d5" />
        <text x="12" y="124" font-family="sans-serif" font-size="10" font-weight="600" fill="#14261e">IVORY</text>
        <text x="12" y="139" font-family="monospace" font-size="9" fill="#66776e">#F6F4EE</text>
      </g>

      <!-- Typography Specimen Card -->
      <g transform="translate(50, 650)">
        <rect x="0" y="0" width="660" height="210" rx="8" fill="#112019" stroke="#223c30" stroke-width="1" />
        <text x="32" y="45" font-family="sans-serif" font-size="11" font-weight="600" fill="#6ee7b7" letter-spacing="2">TYPOGRAPHY HIERARCHY</text>
        <text x="32" y="105" font-family="serif" font-size="44" font-weight="500" fill="#fcfbf9">Cormorant Garamond</text>
        <text x="32" y="150" font-family="sans-serif" font-size="20" font-weight="300" fill="#c5a880">DM Sans Variable · 100 to 900</text>
        <text x="32" y="185" font-family="monospace" font-size="12" fill="#6ee7b7" opacity="0.8">Aa Bb Cc Dd Ee Ff Gg 0123456789 § &amp; ? !</text>
      </g>
    </g>
  `);
}

// 2. Acquisition - Social Post & Comment Thread
function acquisitionSvg() {
  return createSvgWrapper(`
    <!-- Smartphone Frame -->
    <g transform="translate(200, 110)">
      <!-- Phone Shadow & Shell -->
      <rect x="0" y="0" width="560" height="980" rx="48" fill="#0f1b15" stroke="#2d4f40" stroke-width="4" filter="url(#shadow)" />
      <!-- Inner Screen Bezel -->
      <rect x="18" y="18" width="524" height="944" rx="36" fill="#14261e" />
      
      <!-- Dynamic Island / Speaker notch -->
      <rect x="200" y="32" width="124" height="24" rx="12" fill="#09120e" />
      
      <!-- Post Header -->
      <g transform="translate(42, 85)">
        <circle cx="26" cy="26" r="26" fill="#1b3329" stroke="#6ee7b7" stroke-width="1.5" />
        <text x="26" y="33" font-family="serif" font-size="18" font-weight="600" fill="#6ee7b7" text-anchor="middle">V</text>
        <text x="68" y="24" font-family="sans-serif" font-size="15" font-weight="600" fill="#fcfbf9">volkastudio</text>
        <text x="68" y="42" font-family="sans-serif" font-size="11" fill="#6ee7b7">Growth &amp; Authority</text>
        <circle cx="450" cy="26" r="3" fill="#6ee7b7" />
        <circle cx="462" cy="26" r="3" fill="#6ee7b7" />
        <circle cx="474" cy="26" r="3" fill="#6ee7b7" />
      </g>

      <!-- Post Graphic Media Area -->
      <g transform="translate(42, 160)">
        <rect x="0" y="0" width="440" height="360" rx="12" fill="#0d1813" stroke="#243f33" stroke-width="1" />
        <rect x="24" y="24" width="392" height="312" rx="8" fill="url(#mintGlow)" />
        <text x="44" y="110" font-family="serif" font-size="34" font-weight="500" fill="#fcfbf9">Attirer sans</text>
        <text x="44" y="155" font-family="serif" font-size="34" font-style="italic" font-weight="400" fill="#6ee7b7">s'épuiser.</text>
        <text x="44" y="210" font-family="sans-serif" font-size="14" font-weight="300" fill="#d5d0c2" max-width="320">
          Comment transformer une audience passive en opportunités directes.
        </text>
        <rect x="44" y="250" width="160" height="34" rx="4" fill="#6ee7b7" />
        <text x="124" y="272" font-family="sans-serif" font-size="11" font-weight="700" fill="#0d1813" text-anchor="middle" letter-spacing="1">COMMENTEZ "SYSTEM"</text>
      </g>

      <!-- Engagement Counter ribbon -->
      <g transform="translate(42, 545)">
        <text x="0" y="20" font-family="sans-serif" font-size="13" font-weight="600" fill="#6ee7b7">842 mentions "J'aime"</text>
        <text x="320" y="20" font-family="monospace" font-size="12" fill="#c5a880">148 Commentaires</text>
      </g>

      <!-- Comment Thread Section with Automated Trigger -->
      <g transform="translate(42, 590)">
        <!-- Comment 1 -->
        <rect x="0" y="0" width="440" height="90" rx="8" fill="#101f18" stroke="#1d362a" stroke-width="1" />
        <circle cx="28" cy="30" r="14" fill="#2d4f40" />
        <text x="56" y="26" font-family="sans-serif" font-size="12" font-weight="600" fill="#fcfbf9">cabinet_associes</text>
        <text x="56" y="48" font-family="sans-serif" font-size="13" fill="#6ee7b7" font-weight="600">SYSTEM</text>
        <text x="56" y="70" font-family="sans-serif" font-size="10" fill="#889990">Il y a 12m · Répondre</text>

        <!-- Automated Instant Reply (DM Dispatch) -->
        <g transform="translate(24, 102)">
          <rect x="0" y="0" width="416" height="110" rx="8" fill="#182e23" stroke="#6ee7b7" stroke-width="1.2" />
          <text x="20" y="28" font-family="sans-serif" font-size="11" font-weight="600" fill="#6ee7b7">⚡ AUTOMATISATION VOLKA</text>
          <text x="20" y="52" font-family="sans-serif" font-size="12" fill="#fcfbf9">Message privé envoyé instantanément avec</text>
          <text x="20" y="72" font-family="sans-serif" font-size="12" fill="#fcfbf9">votre synthèse stratégique complète.</text>
          <rect x="20" y="82" width="90" height="18" rx="3" fill="#6ee7b7" opacity="0.2" />
          <text x="65" y="95" font-family="monospace" font-size="9" fill="#6ee7b7" text-anchor="middle">STATUS: ENVOYÉ</text>
        </g>

        <!-- Comment 2 -->
        <g transform="translate(0, 230)">
          <rect x="0" y="0" width="440" height="74" rx="8" fill="#101f18" stroke="#1d362a" stroke-width="1" />
          <circle cx="28" cy="28" r="14" fill="#3d3725" />
          <text x="56" y="24" font-family="sans-serif" font-size="12" font-weight="600" fill="#fcfbf9">marion.founder</text>
          <text x="56" y="46" font-family="sans-serif" font-size="13" fill="#6ee7b7" font-weight="600">SYSTEM ! Bravo pour la clarté</text>
        </g>
      </g>
    </g>
  `);
}

// 3. Conversion - Minimalist Laptop with High-Impact CTA
function conversionSvg() {
  return createSvgWrapper(`
    <!-- Laptop Mockup -->
    <g transform="translate(70, 160)">
      <!-- Display Outer Lid -->
      <rect x="30" y="0" width="760" height="520" rx="16" fill="#0b1410" stroke="#253e32" stroke-width="3" filter="url(#shadow)" />
      <!-- Display Screen Area -->
      <rect x="46" y="16" width="728" height="488" rx="8" fill="#fcfbf9" />

      <!-- Browser Chrome -->
      <rect x="46" y="16" width="728" height="42" rx="0" fill="#f0ede4" />
      <circle cx="72" cy="37" r="5" fill="#e07a5f" />
      <circle cx="90" cy="37" r="5" fill="#f4a261" />
      <circle cx="108" cy="37" r="5" fill="#81b29a" />
      <rect x="180" y="27" width="440" height="22" rx="4" fill="#ffffff" stroke="#e0ded6" stroke-width="1" />
      <text x="400" y="42" font-family="sans-serif" font-size="10" fill="#777" text-anchor="middle">volkastudio.com/start</text>

      <!-- Webpage Viewport -->
      <g transform="translate(90, 85)">
        <!-- Step Indicator -->
        <text x="0" y="40" font-family="monospace" font-size="12" font-weight="600" fill="#c5a880" letter-spacing="2">ÉTAPE 01 SUR 04</text>
        
        <!-- Large Question -->
        <text x="0" y="95" font-family="serif" font-size="38" font-weight="500" fill="#14261e">Quel est le levier prioritaire</text>
        <text x="0" y="145" font-family="serif" font-size="38" font-style="italic" font-weight="400" fill="#2d5945">pour votre entreprise ce trimestre ?</text>

        <!-- Radio Selection Cards -->
        <g transform="translate(0, 185)">
          <rect x="0" y="0" width="310" height="52" rx="6" fill="#14261e" stroke="#14261e" stroke-width="1.5" />
          <circle cx="26" cy="26" r="8" fill="#6ee7b7" />
          <text x="48" y="32" font-family="sans-serif" font-size="13" font-weight="600" fill="#fcfbf9">Positionnement de marque &amp; Clarté</text>
        </g>

        <g transform="translate(330, 185)">
          <rect x="0" y="0" width="310" height="52" rx="6" fill="#ffffff" stroke="#d5d0c2" stroke-width="1" />
          <circle cx="26" cy="26" r="8" fill="none" stroke="#bbb" stroke-width="1.5" />
          <text x="48" y="32" font-family="sans-serif" font-size="13" font-weight="500" fill="#444">Acquisition &amp; Pipeline commercial</text>
        </g>

        <!-- Main Hero CTA Button -->
        <g transform="translate(0, 265)">
          <rect x="0" y="0" width="240" height="54" rx="4" fill="#1a3026" />
          <text x="120" y="34" font-family="sans-serif" font-size="13" font-weight="700" fill="#fcfbf9" text-anchor="middle" letter-spacing="1">CONTINUER →</text>
        </g>
      </g>

      <!-- Laptop Base / Keyboard deck -->
      <path d="M 0 520 L 820 520 L 790 560 L 30 560 Z" fill="#162720" stroke="#253e32" stroke-width="2" />
      <rect x="330" y="524" width="160" height="8" rx="4" fill="#0d1813" />
    </g>

    <!-- Metrics Callout Badge (Floating bottom) -->
    <g transform="translate(180, 780)" filter="url(#shadow)">
      <rect x="0" y="0" width="600" height="240" rx="12" fill="#14261e" stroke="#2c5241" stroke-width="1.5" />
      <text x="40" y="50" font-family="sans-serif" font-size="12" font-weight="600" fill="#6ee7b7" letter-spacing="2">CONVERSION PERFORMANCE</text>
      
      <g transform="translate(40, 80)">
        <text x="0" y="55" font-family="serif" font-size="54" font-weight="500" fill="#fcfbf9">68%</text>
        <text x="0" y="85" font-family="sans-serif" font-size="12" fill="#c5a880">Taux de complétion du formulaire</text>
      </g>

      <line x1="280" y1="80" x2="280" y2="190" stroke="#254336" stroke-width="1" />

      <g transform="translate(320, 80)">
        <text x="0" y="55" font-family="serif" font-size="54" font-weight="500" fill="#6ee7b7">0 Friction</text>
        <text x="0" y="85" font-family="sans-serif" font-size="12" fill="#c5a880">Parcours 1 question par écran</text>
      </g>
    </g>
  `);
}

// 4. Ventes - CRM Pipeline Board
function ventesSvg() {
  return createSvgWrapper(`
    <!-- CRM Pipeline Window Container -->
    <g transform="translate(70, 130)">
      <rect x="0" y="0" width="820" height="940" rx="12" fill="#112019" stroke="#223c30" stroke-width="2" filter="url(#shadow)" />
      
      <!-- Window Header -->
      <g transform="translate(40, 45)">
        <text x="0" y="24" font-family="serif" font-size="28" font-weight="600" fill="#fcfbf9">Pipeline Commercial</text>
        <text x="0" y="50" font-family="sans-serif" font-size="12" fill="#6ee7b7" letter-spacing="2">VOLKA STUDIO · SUIVI DES OPPORTUNITÉS</text>
        
        <!-- Filter Pills -->
        <rect x="520" y="10" width="100" height="30" rx="4" fill="#182e24" stroke="#2c5241" stroke-width="1" />
        <text x="570" y="30" font-family="sans-serif" font-size="11" fill="#fcfbf9" text-anchor="middle">Ce mois</text>
        <rect x="630" y="10" width="110" height="30" rx="4" fill="#6ee7b7" />
        <text x="685" y="30" font-family="sans-serif" font-size="11" font-weight="700" fill="#0d1813" text-anchor="middle">+ Opportunité</text>
      </g>

      <!-- KPI Summary Band -->
      <g transform="translate(40, 130)">
        <rect x="0" y="0" width="740" height="80" rx="6" fill="#172b22" stroke="#274639" stroke-width="1" />
        <text x="30" y="35" font-family="sans-serif" font-size="11" fill="#c5a880">VALEUR DU PIPELINE</text>
        <text x="30" y="62" font-family="monospace" font-size="20" font-weight="700" fill="#fcfbf9">148 500 €</text>

        <line x1="260" y1="15" x2="260" y2="65" stroke="#274639" stroke-width="1" />
        <text x="290" y="35" font-family="sans-serif" font-size="11" fill="#c5a880">DOSSIERS ACTIFS</text>
        <text x="290" y="62" font-family="monospace" font-size="20" font-weight="700" fill="#6ee7b7">18 Comptes</text>

        <line x1="510" y1="15" x2="510" y2="65" stroke="#274639" stroke-width="1" />
        <text x="540" y="35" font-family="sans-serif" font-size="11" fill="#c5a880">DÉLAI MOYEN CLOSING</text>
        <text x="540" y="62" font-family="monospace" font-size="20" font-weight="700" fill="#fcfbf9">14 Jours</text>
      </g>

      <!-- Kanban Column 1: Inbound / Audit -->
      <g transform="translate(40, 240)">
        <rect x="0" y="0" width="230" height="650" rx="6" fill="#14261e" stroke="#1f392d" stroke-width="1" />
        <text x="18" y="32" font-family="sans-serif" font-size="12" font-weight="700" fill="#6ee7b7">01 · AUDIT QUALIFIÉ (4)</text>
        <line x1="18" y1="46" x2="212" y2="46" stroke="#1f392d" stroke-width="1" />

        <!-- Deal Card 1 -->
        <g transform="translate(14, 60)">
          <rect x="0" y="0" width="202" height="135" rx="5" fill="#1a3026" stroke="#2c5241" stroke-width="1" />
          <rect x="14" y="16" width="70" height="18" rx="3" fill="#6ee7b7" opacity="0.2" />
          <text x="49" y="29" font-family="monospace" font-size="9" fill="#6ee7b7" text-anchor="middle">SYSTÈME</text>
          <text x="14" y="58" font-family="sans-serif" font-size="14" font-weight="600" fill="#fcfbf9">Groupe Hôtelier</text>
          <text x="14" y="78" font-family="sans-serif" font-size="11" fill="#a0b2aa">Refonte &amp; Acquisition</text>
          <text x="14" y="112" font-family="monospace" font-size="13" font-weight="700" fill="#c5a880">14 500 €</text>
        </g>

        <!-- Deal Card 2 -->
        <g transform="translate(14, 210)">
          <rect x="0" y="0" width="202" height="135" rx="5" fill="#1a3026" stroke="#2c5241" stroke-width="1" />
          <rect x="14" y="16" width="60" height="18" rx="3" fill="#c5a880" opacity="0.2" />
          <text x="44" y="29" font-family="monospace" font-size="9" fill="#c5a880" text-anchor="middle">CLARTÉ</text>
          <text x="14" y="58" font-family="sans-serif" font-size="14" font-weight="600" fill="#fcfbf9">Fintech B2B</text>
          <text x="14" y="78" font-family="sans-serif" font-size="11" fill="#a0b2aa">Positionnement &amp; Site</text>
          <text x="14" y="112" font-family="monospace" font-size="13" font-weight="700" fill="#c5a880">8 000 €</text>
        </g>
      </g>

      <!-- Kanban Column 2: Proposition -->
      <g transform="translate(295, 240)">
        <rect x="0" y="0" width="230" height="650" rx="6" fill="#14261e" stroke="#1f392d" stroke-width="1" />
        <text x="18" y="32" font-family="sans-serif" font-size="12" font-weight="700" fill="#c5a880">02 · PROPOSITION (3)</text>
        <line x1="18" y1="46" x2="212" y2="46" stroke="#1f392d" stroke-width="1" />

        <!-- Deal Card 3 -->
        <g transform="translate(14, 60)">
          <rect x="0" y="0" width="202" height="135" rx="5" fill="#1a3026" stroke="#c5a880" stroke-width="1.2" />
          <rect x="14" y="16" width="80" height="18" rx="3" fill="#c5a880" opacity="0.3" />
          <text x="54" y="29" font-family="monospace" font-size="9" fill="#c5a880" text-anchor="middle">SUR-MESURE</text>
          <text x="14" y="58" font-family="sans-serif" font-size="14" font-weight="600" fill="#fcfbf9">Maison de Luxe</text>
          <text x="14" y="78" font-family="sans-serif" font-size="11" fill="#a0b2aa">Écosystème Digital</text>
          <text x="14" y="112" font-family="monospace" font-size="13" font-weight="700" fill="#6ee7b7">28 000 €</text>
        </g>
      </g>

      <!-- Kanban Column 3: Closing / Signé -->
      <g transform="translate(550, 240)">
        <rect x="0" y="0" width="230" height="650" rx="6" fill="#14261e" stroke="#1f392d" stroke-width="1" />
        <text x="18" y="32" font-family="sans-serif" font-size="12" font-weight="700" fill="#6ee7b7">03 · SIGNÉ / ACTIF (5)</text>
        <line x1="18" y1="46" x2="212" y2="46" stroke="#1f392d" stroke-width="1" />

        <!-- Deal Card 4 -->
        <g transform="translate(14, 60)">
          <rect x="0" y="0" width="202" height="135" rx="5" fill="#182e23" stroke="#6ee7b7" stroke-width="1.5" />
          <rect x="14" y="16" width="60" height="18" rx="3" fill="#6ee7b7" />
          <text x="44" y="29" font-family="monospace" font-size="9" font-weight="700" fill="#0d1813" text-anchor="middle">SIGNÉ ✓</text>
          <text x="14" y="58" font-family="sans-serif" font-size="14" font-weight="600" fill="#fcfbf9">Atelier d'Architecture</text>
          <text x="14" y="78" font-family="sans-serif" font-size="11" fill="#a0b2aa">Sprint Stratégique</text>
          <text x="14" y="112" font-family="monospace" font-size="13" font-weight="700" fill="#6ee7b7">12 000 €</text>
        </g>
      </g>
    </g>
  `);
}

// 5. Automatisation - Connected Steps Workflow Schema
function automatisationSvg() {
  return createSvgWrapper(`
    <!-- Workflow Canvas -->
    <g transform="translate(80, 120)">
      <rect x="0" y="0" width="800" height="960" rx="14" fill="#0e1b15" stroke="#254336" stroke-width="2" filter="url(#shadow)" />
      
      <!-- Canvas Header -->
      <g transform="translate(45, 50)">
        <text x="0" y="24" font-family="serif" font-size="28" font-weight="600" fill="#fcfbf9">Architecture d'Automatisation</text>
        <text x="0" y="50" font-family="sans-serif" font-size="12" fill="#6ee7b7" letter-spacing="2">SYNCHRONISATION 24/7 SANS FRICTION</text>
      </g>

      <!-- Connecting Flowlines (curved with glowing gradient) -->
      <path d="M 400 190 L 400 310" stroke="#6ee7b7" stroke-width="3" stroke-dasharray="6 4" />
      <polygon points="396,310 404,310 400,320" fill="#6ee7b7" />

      <path d="M 400 420 L 400 540" stroke="#6ee7b7" stroke-width="3" stroke-dasharray="6 4" />
      <polygon points="396,540 404,540 400,550" fill="#6ee7b7" />

      <path d="M 400 650 L 400 770" stroke="#6ee7b7" stroke-width="3" stroke-dasharray="6 4" />
      <polygon points="396,770 404,770 400,780" fill="#6ee7b7" />

      <!-- Step Node 1: Social Comment Keyword Trigger -->
      <g transform="translate(160, 110)">
        <rect x="0" y="0" width="480" height="90" rx="8" fill="#14261e" stroke="#6ee7b7" stroke-width="1.5" />
        <circle cx="45" cy="45" r="22" fill="#1c362a" stroke="#6ee7b7" stroke-width="1" />
        <text x="45" y="51" font-family="sans-serif" font-size="16" fill="#6ee7b7" text-anchor="middle">💬</text>
        <text x="85" y="38" font-family="sans-serif" font-size="11" font-weight="700" fill="#6ee7b7" letter-spacing="1">DÉCLENCHEUR : COMMENTAIRE INSTAGRAM</text>
        <text x="85" y="60" font-family="sans-serif" font-size="14" font-weight="500" fill="#fcfbf9">Détection du mot-clé "SYSTEM" sous un post</text>
      </g>

      <!-- Step Node 2: Direct Message Dispatch -->
      <g transform="translate(160, 330)">
        <rect x="0" y="0" width="480" height="100" rx="8" fill="#172b22" stroke="#2c5241" stroke-width="1.5" />
        <circle cx="45" cy="50" r="22" fill="#203d30" stroke="#c5a880" stroke-width="1" />
        <text x="45" y="56" font-family="sans-serif" font-size="16" fill="#c5a880" text-anchor="middle">✉️</text>
        <text x="85" y="38" font-family="sans-serif" font-size="11" font-weight="700" fill="#c5a880" letter-spacing="1">ACTION 1 : RÉPONSE PRIVÉE INSTANTANÉE</text>
        <text x="85" y="60" font-family="sans-serif" font-size="14" font-weight="500" fill="#fcfbf9">Envoi en DM du lien personnalisé d'audit</text>
        <text x="85" y="80" font-family="monospace" font-size="11" fill="#6ee7b7">Temps de réponse moyen : 4.2 secondes</text>
      </g>

      <!-- Step Node 3: CRM Record & Lead Enrichment -->
      <g transform="translate(160, 560)">
        <rect x="0" y="0" width="480" height="100" rx="8" fill="#172b22" stroke="#2c5241" stroke-width="1.5" />
        <circle cx="45" cy="50" r="22" fill="#203d30" stroke="#6ee7b7" stroke-width="1" />
        <text x="45" y="56" font-family="sans-serif" font-size="16" fill="#6ee7b7" text-anchor="middle">📊</text>
        <text x="85" y="38" font-family="sans-serif" font-size="11" font-weight="700" fill="#6ee7b7" letter-spacing="1">ACTION 2 : CRÉATION DANS LE PIPELINE CRM</text>
        <text x="85" y="60" font-family="sans-serif" font-size="14" font-weight="500" fill="#fcfbf9">Fiche contact créée avec canal source &amp; UTM</text>
        <text x="85" y="80" font-family="monospace" font-size="11" fill="#c5a880">Statut : Qualifié pour prise de contact</text>
      </g>

      <!-- Step Node 4: Automated Follow-up Email -->
      <g transform="translate(160, 790)">
        <rect x="0" y="0" width="480" height="90" rx="8" fill="#14261e" stroke="#6ee7b7" stroke-width="1.5" />
        <circle cx="45" cy="45" r="22" fill="#1c362a" stroke="#6ee7b7" stroke-width="1" />
        <text x="45" y="51" font-family="sans-serif" font-size="16" fill="#6ee7b7" text-anchor="middle">📬</text>
        <text x="85" y="38" font-family="sans-serif" font-size="11" font-weight="700" fill="#6ee7b7" letter-spacing="1">ACTION 3 : ACCUSÉ ET SÉQUENCE RELATIONNELLE</text>
        <text x="85" y="60" font-family="sans-serif" font-size="14" font-weight="500" fill="#fcfbf9">Email d'engagement avec rapport stratégique</text>
      </g>
    </g>
  `);
}

async function generateAll() {
  const images = [
    { name: 'service-perception.webp', svg: perceptionSvg() },
    { name: 'service-acquisition.webp', svg: acquisitionSvg() },
    { name: 'service-conversion.webp', svg: conversionSvg() },
    { name: 'service-ventes.webp', svg: ventesSvg() },
    { name: 'service-automatisation.webp', svg: automatisationSvg() },
  ];

  for (const img of images) {
    const dest = path.join(outputDir, img.name);
    const buffer = Buffer.from(img.svg);
    await sharp(buffer)
      .resize(W, H)
      .webp({ quality: 85 })
      .toFile(dest);
    
    const stats = fs.statSync(dest);
    console.log(`Generated ${img.name}: ${stats.size} bytes (${(stats.size / 1024).toFixed(1)} KB)`);
  }
}

generateAll().catch(err => {
  console.error(err);
  process.exit(1);
});
