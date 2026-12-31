import type { ReactNode } from 'react';
import { Columns, Disc, Field, NordicCross, Rows, Star } from './flag-shapes';

const SERBIA = (
  <>
    <Rows colors={['#C6363C', '#0C4076', '#fff']} />
    <path fill="#fff" d="M5 3.5h4.4v4.2q0 2.4-2.2 3.2Q5 10.1 5 7.7z" />
    <path fill="#C6363C" d="M5.6 4.1h3.2v3.5q0 1.9-1.6 2.6-1.6-.7-1.6-2.6z" />
    <path fill="#EDB92E" d="M5.6 3.5V1.9l.8.7.8-1 .8 1 .8-.7v1.6z" />
  </>
);

const NORWAY = (
  <>
    <Field color="#BA0C2F" />
    <path fill="#fff" d="M5 0h4v15H5zM0 5.5h20v4H0z" />
    <path fill="#00205B" d="M6 0h2v15H6zM0 6.5h20v2H0z" />
  </>
);

const ROMANIA = <Columns colors={['#002B7F', '#FCD116', '#CE1126']} />;

export const EUROPEAN_FLAGS: Readonly<Record<string, ReactNode>> = {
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
  ka: (
    <>
      <Field color="#fff" />
      <path fill="#E8112D" d="M8.5 0h3v15h-3zM0 6h20v3H0z" />
      <path
        stroke="#E8112D"
        d="M4.25 1.7v2.6M2.95 3h2.6M15.75 1.7v2.6M14.45 3h2.6M4.25 10.7v2.6M2.95 12h2.6M15.75 10.7v2.6M14.45 12h2.6"
      />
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
  pt: (
    <>
      <Field color="#F00" />
      <path fill="#060" d="M0 0h8v15H0z" />
      <circle cx="8" cy="7.5" r="2.8" fill="#FF0" />
      <circle cx="8" cy="7.5" r="1.5" fill="#fff" stroke="#F00" strokeWidth=".9" />
    </>
  ),
  sv: <NordicCross field="#006AA7" cross="#FECC02" />,
  no: NORWAY,
  nb: NORWAY,
  nn: NORWAY,
  ro: ROMANIA,
  mo: ROMANIA,
  sr: SERBIA,
  sh: SERBIA,
  be: (
    <>
      <Field color="#fff" />
      <path fill="#CE1720" d="M0 5h20v5H0z" />
    </>
  ),
  bs: (
    <>
      <Field color="#002395" />
      <path fill="#FECB00" d="M6 0h11v15z" />
      {[1, 4.3, 7.6, 10.9].map((offset) => (
        <Star key={offset} color="#fff" x={3.5 + offset * 0.73} y={offset + 1} r={1.3} />
      ))}
    </>
  ),
  ca: (
    <>
      <Field color="#FCDD09" />
      <path
        fill="#DA121A"
        d="M0 1.67h20v1.66H0zM0 5h20v1.67H0zM0 8.33h20V10H0zM0 11.67h20v1.66H0z"
      />
    </>
  ),
  cy: (
    <>
      <Field color="#111" />
      <path fill="#FFD200" d="M8.5 0h3v15h-3zM0 6h20v3H0z" />
    </>
  ),
  eu: (
    <>
      <Field color="#D52B1E" />
      <path d="M0 0l20 15M20 0L0 15" stroke="#007A3D" strokeWidth="2.2" />
      <path d="M10 0v15M0 7.5h20" stroke="#fff" strokeWidth="2.2" />
    </>
  ),
  fo: (
    <>
      <Field color="#fff" />
      <path fill="#005EB9" d="M5 0h4v15H5zM0 5.5h20v4H0z" />
      <path fill="#EF303E" d="M6 0h2v15H6zM0 6.5h20v2H0z" />
    </>
  ),
  ga: <Columns colors={['#169B62', '#fff', '#FF883E']} />,
  gd: (
    <>
      <Field color="#005EB8" />
      <path d="M0 0l20 15M20 0L0 15" stroke="#fff" strokeWidth="2.8" />
    </>
  ),
  gl: (
    <>
      <Field color="#fff" />
      <path d="M0 0l20 15" stroke="#09C" strokeWidth="3.2" />
    </>
  ),
  hr: (
    <>
      <Rows colors={['#F00', '#fff', '#171796']} />
      <path
        fill="#fff"
        stroke="#F00"
        strokeWidth=".4"
        d="M7.5 4h5v4.5q0 2-2.5 2.8-2.5-.8-2.5-2.8z"
      />
      <path
        fill="#F00"
        d="M7.5 4h1.25v1.5H7.5zM10 4h1.25v1.5H10zM8.75 5.5H10V7H8.75zM11.25 5.5h1.25V7h-1.25zM7.5 7h1.25v1.5H7.5zM10 7h1.25v1.5H10zM8.75 8.5H10V10H8.75zM11.25 8.5h1.1V10h-1.1z"
      />
    </>
  ),
  hy: <Rows colors={['#D90012', '#0033A0', '#F2A800']} />,
  is: (
    <>
      <Field color="#02529C" />
      <path fill="#fff" d="M5 0h4v15H5zM0 5.5h20v4H0z" />
      <path fill="#DC1E35" d="M6 0h2v15H6zM0 6.5h20v2H0z" />
    </>
  ),
  la: (
    <>
      <Columns colors={['#FFE000', '#fff']} />
      <path d="M13 4.5l4 6M17 4.5l-4 6" stroke="#8C8C8C" strokeWidth="1" />
      <Disc color="#C9A227" x={15} y={4} r={1.2} />
    </>
  ),
  lb: <Rows colors={['#ED2939', '#fff', '#00A1DE']} />,
  mk: (
    <>
      <Field color="#D20000" />
      <path
        fill="#FFE600"
        d="M8.5 0h3L10 7.5zM8.5 15h3L10 7.5zM0 6v3l10-1.5zM20 6v3L10 7.5zM0 0h3l7 7.5zM20 0h-3l-7 7.5zM0 15h3l7-7.5zM20 15h-3l-7-7.5z"
      />
      <circle cx="10" cy="7.5" r="2.4" fill="#FFE600" stroke="#D20000" strokeWidth=".7" />
    </>
  ),
  mt: <Columns colors={['#fff', '#CF142B']} />,
  ru: <Rows colors={['#fff', '#0039A6', '#D52B1E']} />,
  sk: (
    <>
      <Rows colors={['#fff', '#0B4EA2', '#EE1C25']} />
      <path
        fill="#EE1C25"
        stroke="#fff"
        strokeWidth=".7"
        d="M3 3.5h6.5v4.7q0 2.5-3.25 3.7Q3 10.7 3 8.2z"
      />
      <path stroke="#fff" strokeWidth=".9" d="M6.25 4.4V9M4.9 5.7h2.7M4.4 7.3h3.7" />
      <path fill="#0B4EA2" d="M4.2 9.7q1-.9 2-.3 1.1-.6 2.1.3-.6.9-2.05 1.5-1.4-.6-2.05-1.5z" />
    </>
  ),
  sl: (
    <>
      <Rows colors={['#fff', '#005DA4', '#ED1C24']} />
      <path
        fill="#005DA4"
        stroke="#ED1C24"
        strokeWidth=".4"
        d="M4 2.7h4v3.5q0 1.5-2 2.3-2-.8-2-2.3z"
      />
      <path fill="#fff" d="M4.3 6.7L5.2 5.3l.8-1.2.8 1.2.9 1.4q-.5.9-1.7 1.4-1.2-.5-1.7-1.4z" />
    </>
  ),
  sq: (
    <>
      <Field color="#E41E20" />
      <path
        fill="#111"
        d="M10 4.2L8.9 2.6 7.3 3.1l1.2.7-.3 1.2L5 3.6l.5 1.9-1 .1.9 1.5-.8.5 1.2 1.1-.5.7 2.3.2-1.1 1.9 1.8-.6L10 12.8l1.7-1.9 1.8.6-1.1-1.9 2.3-.2-.5-.7 1.2-1.1-.8-.5.9-1.5-1-.1.5-1.9-3.2 1.4-.3-1.2 1.2-.7-1.6-.5z"
      />
    </>
  ),
};
