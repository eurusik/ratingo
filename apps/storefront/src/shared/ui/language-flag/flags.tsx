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
};
