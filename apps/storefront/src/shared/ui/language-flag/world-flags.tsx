import type { ReactNode } from 'react';
import { Columns, Crescent, Disc, Field, Rows, Star } from './flag-shapes';

const INDIA = (
  <>
    <Rows colors={['#FF9933', '#fff', '#138808']} />
    <circle cx="10" cy="7.5" r="1.7" fill="none" stroke="#000080" strokeWidth=".7" />
    <Disc color="#000080" r={0.6} />
  </>
);

const HONG_KONG = (
  <>
    <Field color="#DE2910" />
    {[0, 72, 144, 216, 288].map((turn) => (
      <ellipse
        key={turn}
        cx="10"
        cy="4.7"
        rx="1.5"
        ry="2.5"
        fill="#fff"
        transform={`rotate(${turn} 10 7.5)`}
      />
    ))}
    <Disc color="#DE2910" r={0.7} />
  </>
);

const SOUTH_AFRICA = (
  <>
    <Field color="#E03C31" />
    <path fill="#001489" d="M0 7.5h20V15H0z" />
    <path fill="none" stroke="#fff" strokeWidth="5" d="M0 0l10 7.5L0 15M9 7.5h11" />
    <path fill="none" stroke="#007749" strokeWidth="3" d="M0 0l10 7.5L0 15M9 7.5h11" />
    <path fill="#FFB81C" d="M0 2.3l7 5.2-7 5.2z" />
    <path fill="#111" d="M0 3.7l5.1 3.8L0 11.3z" />
  </>
);

const NIGERIA = (
  <>
    <Field color="#008751" />
    <path fill="#fff" d="M6.67 0h6.66v15H6.67z" />
  </>
);

const ISRAEL = (
  <>
    <Field color="#fff" />
    <path fill="#0038B8" d="M0 1.5h20v2H0zM0 11.5h20v2H0z" />
    <path
      fill="none"
      stroke="#0038B8"
      strokeWidth=".7"
      d="M10 4.7l2.4 4.2H7.6zM10 10.3L7.6 6.1h4.8z"
    />
  </>
);

const INDONESIA = <Rows colors={['#CE1126', '#fff']} />;

const GHANA = (
  <>
    <Rows colors={['#CE1126', '#FCD116', '#006B3F']} />
    <Star color="#111" y={7.7} r={2.4} />
  </>
);

export const WORLD_FLAGS: Readonly<Record<string, ReactNode>> = {
  ja: (
    <>
      <Field color="#fff" />
      <circle cx="10" cy="7.5" r="4.4" fill="#BC002D" />
    </>
  ),
  ko: (
    <>
      <Field color="#fff" />
      <circle cx="10" cy="7.5" r="3.6" fill="#0047A0" />
      <path
        fill="#CD2E3A"
        d="M6.4 7.5a3.6 3.6 0 0 1 7.2 0a1.8 1.8 0 0 1-3.6 0a1.8 1.8 0 0 0-3.6 0z"
      />
      <path d="M3 5l2-2.5M15 2.5L17 5M3 10l2 2.5M15 12.5l2-2.5" stroke="#111" strokeWidth="1.5" />
    </>
  ),
  zh: (
    <>
      <Field color="#EE1C25" />
      <path fill="#FF0" d="M5 2.2l.9 2.7h2.8L6.4 6.6l.9 2.7L5 7.6 2.7 9.3l.9-2.7-2.3-1.7h2.8z" />
      <circle cx="10.2" cy="2.2" r=".7" fill="#FF0" />
      <circle cx="12" cy="4" r=".7" fill="#FF0" />
      <circle cx="12" cy="6.6" r=".7" fill="#FF0" />
      <circle cx="10.2" cy="8.4" r=".7" fill="#FF0" />
    </>
  ),
  th: (
    <>
      <Field color="#A51931" />
      <path fill="#fff" d="M0 2.5h20v10H0z" />
      <path fill="#2D2A4A" d="M0 5h20v5H0z" />
    </>
  ),
  tr: (
    <>
      <Field color="#E30A17" />
      <circle cx="7.5" cy="7.5" r="3.6" fill="#fff" />
      <circle cx="8.4" cy="7.5" r="2.9" fill="#E30A17" />
      <path fill="#fff" d="M11.2 7.5l2.7-.9-1.7 2.3V6.1l1.7 2.3z" />
    </>
  ),
  id: INDONESIA,
  jv: INDONESIA,
  su: INDONESIA,
  he: ISRAEL,
  yi: ISRAEL,
  hi: INDIA,
  as: INDIA,
  gu: INDIA,
  kn: INDIA,
  ml: INDIA,
  mr: INDIA,
  or: INDIA,
  pa: INDIA,
  sa: INDIA,
  ta: INDIA,
  te: INDIA,
  cn: HONG_KONG,
  yue: HONG_KONG,
  af: SOUTH_AFRICA,
  st: SOUTH_AFRICA,
  tn: SOUTH_AFRICA,
  xh: SOUTH_AFRICA,
  zu: SOUTH_AFRICA,
  ha: NIGERIA,
  ig: NIGERIA,
  yo: NIGERIA,
  ak: GHANA,
  ee: GHANA,
  tw: GHANA,
  bm: <Columns colors={['#14B53A', '#FCD116', '#CE1126']} />,
  am: (
    <>
      <Rows colors={['#078930', '#FCDD09', '#DA121A']} />
      <Disc color="#0F47AF" r={3.5} />
      <Star color="#FCDD09" r={2.6} />
    </>
  ),
  ar: (
    <>
      <Rows colors={['#CE1126', '#fff', '#111']} />
      <path fill="#C09300" d="M8.3 5.7l1.3.8.4-.9.4.9 1.3-.8-.4 2.7.5.9H8.2l.5-.9z" />
    </>
  ),
  bn: (
    <>
      <Field color="#006A4E" />
      <Disc color="#F42A41" x={9} r={4.6} />
    </>
  ),
  eo: (
    <>
      <Field color="#090" />
      <path fill="#fff" d="M0 0h8.5v8.5H0z" />
      <Star color="#090" x={4.25} y={4.4} r={3.4} />
    </>
  ),
  fa: (
    <>
      <Rows colors={['#239F40', '#fff', '#DA0000']} />
      <circle cx="10" cy="7.5" r="1.5" fill="none" stroke="#DA0000" strokeWidth=".7" />
      <path stroke="#DA0000" strokeWidth=".7" d="M10 5.5v4" />
    </>
  ),
  ht: <Rows colors={['#00209F', '#D21034']} />,
  kk: (
    <>
      <Field color="#00AFCA" />
      <Disc color="#FEC50C" y={6} r={2.6} />
      <path fill="none" stroke="#FEC50C" strokeWidth="1.3" d="M5 7.5q1 4.5 5 4.5t5-4.5" />
    </>
  ),
  km: (
    <>
      <Field color="#032EA1" />
      <path fill="#E00025" d="M0 3.75h20v7.5H0z" />
      <path
        fill="#fff"
        d="M5.5 10.3V9.2h1V7l.9-1 .9 1v.7h.8V6l.9-1.6.9 1.6v1.7h.8V7l.9-1 .9 1v2.2h1v1.1z"
      />
    </>
  ),
  ku: (
    <>
      <Rows colors={['#ED2024', '#fff', '#278E43']} />
      <Disc color="#FEBD11" r={2.6} />
    </>
  ),
  ky: (
    <>
      <Field color="#E8112D" />
      <Disc color="#FFEF00" r={3.8} />
      <circle cx="10" cy="7.5" r="2" fill="#FFEF00" stroke="#E8112D" strokeWidth=".7" />
    </>
  ),
  lo: (
    <>
      <Field color="#CE1126" />
      <path fill="#002868" d="M0 3.75h20v7.5H0z" />
      <Disc color="#fff" r={3} />
    </>
  ),
  mg: (
    <>
      <Rows colors={['#FC3D32', '#007E3A']} />
      <path fill="#fff" d="M0 0h6.67v15H0z" />
    </>
  ),
  mn: (
    <>
      <Field color="#C4272F" />
      <path fill="#015197" d="M6.67 0h6.66v15H6.67z" />
      <path fill="#F9CF02" d="M2 7h.8v5H2zM4 7h.8v5H4zM3 8.8h.8v1.4H3z" />
      <Disc color="#F9CF02" x={3.4} y={5} r={1.2} />
    </>
  ),
  ms: (
    <>
      <Field color="#fff" />
      <path
        stroke="#CC0001"
        strokeWidth="1.07"
        d="M0 .535h20M0 2.68h20M0 4.82h20M0 6.96h20M0 9.1h20M0 11.25h20M0 13.39h20"
      />
      <path fill="#010066" d="M0 0h10.5v8.57H0z" />
      <Crescent color="#FC0" field="#010066" x={4} y={4.3} r={2.8} />
      <Star color="#FC0" x={7.4} y={4.3} r={2} />
    </>
  ),
  my: (
    <>
      <Rows colors={['#FECB00', '#34B233', '#EA2839']} />
      <Star color="#fff" y={8} r={5} />
    </>
  ),
  ne: (
    <>
      <Field color="#fff" />
      <path fill="#DC143C" stroke="#003893" strokeWidth="1" d="M4.5 1l9 6H8l5.5 7h-9z" />
      <Disc color="#fff" x={7} y={5.2} r={0.9} />
      <Disc color="#fff" x={7} y={11} r={1.2} />
    </>
  ),
  ps: <Columns colors={['#111', '#D32011', '#007A36']} />,
  rw: (
    <>
      <Field color="#00A1DE" />
      <path fill="#FAD201" d="M0 7.5h20v3.75H0z" />
      <path fill="#20603D" d="M0 11.25h20V15H0z" />
      <Disc color="#E5BE01" x={15.5} y={3.7} r={1.8} />
    </>
  ),
  si: (
    <>
      <Field color="#FFBE29" />
      <path fill="#00534E" d="M1 1.2h2.5v12.6H1z" />
      <path fill="#EB7400" d="M3.5 1.2H6v12.6H3.5z" />
      <path fill="#8D153A" d="M7 1.2h12v12.6H7z" />
      <path fill="#FFBE29" d="M9.5 11.5V9l1-3 1.6-1.5L13.5 6l3 .5v5h-1.2V9.5h-3.3v2z" />
    </>
  ),
  so: (
    <>
      <Field color="#4189DD" />
      <Star color="#fff" y={7.8} r={4} />
    </>
  ),
  sw: (
    <>
      <Field color="#1EB53A" />
      <path fill="#00A3DD" d="M20 0v15H0z" />
      <path d="M0 15L20 0" stroke="#FCD116" strokeWidth="5.5" />
      <path d="M0 15L20 0" stroke="#111" strokeWidth="3.6" />
    </>
  ),
  tg: (
    <>
      <Field color="#fff" />
      <path fill="#C00" d="M0 0h20v4.3H0z" />
      <path fill="#060" d="M0 10.7h20V15H0z" />
      <path fill="#F8C300" d="M7.7 9.3V7l1.1.9L10 6.2l1.2 1.7 1.1-.9v2.3z" />
    </>
  ),
  tk: (
    <>
      <Field color="#00843D" />
      <path fill="#D22630" d="M3 0h4v15H3z" />
      <path stroke="#fff" strokeWidth="1.2" strokeDasharray="1.4 1.2" d="M5 1v13" />
      <Crescent color="#fff" field="#00843D" x={11.5} y={4.5} r={2.6} />
    </>
  ),
  tl: (
    <>
      <Rows colors={['#0038A8', '#CE1126']} />
      <path fill="#fff" d="M0 0l12 7.5L0 15z" />
      <Disc color="#FCD116" x={4} r={1.9} />
    </>
  ),
  ur: (
    <>
      <Field color="#01411C" />
      <path fill="#fff" d="M0 0h5v15H0z" />
      <Crescent color="#fff" field="#01411C" x={12} r={3.8} />
      <Star color="#fff" x={14.6} y={5.5} r={1.5} />
    </>
  ),
  uz: (
    <>
      <Rows colors={['#0099B5', '#fff', '#1EB53A']} />
      <path fill="#CE1126" d="M0 4.7h20v.6H0zM0 9.7h20v.6H0z" />
      <Crescent color="#fff" field="#0099B5" x={3.6} y={2.4} r={1.7} />
      <path stroke="#fff" strokeWidth=".9" strokeDasharray=".9 .8" d="M6.7 1.5H12M6.7 3.3H12" />
    </>
  ),
  vi: (
    <>
      <Field color="#DA251D" />
      <Star color="#FF0" y={7.8} r={4.6} />
    </>
  ),
  wo: (
    <>
      <Columns colors={['#00853F', '#FDEF42', '#E31B23']} />
      <Star color="#00853F" y={7.7} r={2.4} />
    </>
  ),
};
