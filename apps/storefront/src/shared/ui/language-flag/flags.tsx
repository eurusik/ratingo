import type { ReactNode } from 'react';

function Field({ color }: { color: string }) {
  return <path fill={color} d="M0 0h20v15H0z" />;
}

function Rows({ colors }: { colors: readonly string[] }) {
  const height = 15 / colors.length;
  return colors.map((color, index) => (
    <path key={color} fill={color} d={`M0 ${index * height}h20v${height}H0z`} />
  ));
}

function Columns({ colors }: { colors: readonly string[] }) {
  const width = 20 / colors.length;
  return colors.map((color, index) => (
    <path key={color} fill={color} d={`M${index * width} 0h${width}v15h-${width}z`} />
  ));
}

function NordicCross({ field, cross }: { field: string; cross: string }) {
  return (
    <>
      <Field color={field} />
      <path fill={cross} d="M5.5 0h3v15h-3zM0 6h20v3H0z" />
    </>
  );
}

export const FLAGS: Readonly<Partial<Record<string, ReactNode>>> = {
  uk: <Rows colors={['#0057B7', '#FFD700']} />,
  en: (
    <>
      <Field color="#012169" />
      <path d="M0 0l20 15M20 0L0 15" stroke="#fff" strokeWidth="3" />
      <path d="M0 0l20 15M20 0L0 15" stroke="#C8102E" strokeWidth="1.1" />
      <path d="M10 0v15M0 7.5h20" stroke="#fff" strokeWidth="5" />
      <path d="M10 0v15M0 7.5h20" stroke="#C8102E" strokeWidth="2.8" />
    </>
  ),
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
  de: <Rows colors={['#000', '#D00', '#FFCE00']} />,
  fr: <Columns colors={['#0055A4', '#fff', '#EF4135']} />,
  es: (
    <>
      <Field color="#AA151B" />
      <path fill="#F1BF00" d="M0 3.75h20v7.5H0z" />
    </>
  ),
  it: <Columns colors={['#009246', '#fff', '#CE2B37']} />,
  pl: <Rows colors={['#fff', '#DC143C']} />,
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
  az: <Rows colors={['#00B5E2', '#EF3340', '#509E2F']} />,
  bg: <Rows colors={['#fff', '#00966E', '#D62612']} />,
  cs: (
    <>
      <Rows colors={['#fff', '#D7141A']} />
      <path fill="#11457E" d="M0 0l10 7.5L0 15z" />
    </>
  ),
  da: <NordicCross field="#C8102E" cross="#fff" />,
  el: (
    <>
      <Field color="#0D5EAF" />
      <path fill="#fff" d="M0 1.67h20v1.66H0zM0 5h20v1.67H0zM0 8.33h20V10H0zM0 11.67h20v1.66H0z" />
      <path fill="#0D5EAF" d="M0 0h8.33v8.33H0z" />
      <path fill="#fff" d="M3.33 0H5v8.33H3.33zM0 3.33h8.33V5H0z" />
    </>
  ),
  et: <Rows colors={['#0072CE', '#111', '#fff']} />,
  fi: <NordicCross field="#fff" cross="#003580" />,
  hu: <Rows colors={['#CE2939', '#fff', '#477050']} />,
  id: <Rows colors={['#CE1126', '#fff']} />,
  ka: (
    <>
      <Field color="#fff" />
      <path fill="#E8112D" d="M8.5 0h3v15h-3zM0 6h20v3H0z" />
    </>
  ),
  lt: <Rows colors={['#FDB913', '#006A44', '#C1272D']} />,
  lv: (
    <>
      <Field color="#9E3039" />
      <path fill="#fff" d="M0 6h20v3H0z" />
    </>
  ),
  nl: <Rows colors={['#AE1C28', '#fff', '#21468B']} />,
  no: (
    <>
      <Field color="#BA0C2F" />
      <path fill="#fff" d="M5 0h4v15H5zM0 5.5h20v4H0z" />
      <path fill="#00205B" d="M6 0h2v15H6zM0 6.5h20v2H0z" />
    </>
  ),
  pt: (
    <>
      <Field color="#F00" />
      <path fill="#060" d="M0 0h8v15H0z" />
      <circle cx="8" cy="7.5" r="2.8" fill="#FF0" />
      <circle cx="8" cy="7.5" r="1.5" fill="#fff" stroke="#F00" strokeWidth=".9" />
    </>
  ),
  ro: <Columns colors={['#002B7F', '#FCD116', '#CE1126']} />,
  sv: <NordicCross field="#006AA7" cross="#FECC02" />,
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
};
