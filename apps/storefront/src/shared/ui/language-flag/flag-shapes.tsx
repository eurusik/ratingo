export function Field({ color }: { color: string }) {
  return <path fill={color} d="M0 0h20v15H0z" />;
}

export function Rows({ colors }: { colors: readonly string[] }) {
  const height = 15 / colors.length;
  return colors.map((color, index) => (
    <path key={color} fill={color} d={`M0 ${index * height}h20v${height}H0z`} />
  ));
}

export function Columns({ colors }: { colors: readonly string[] }) {
  const width = 20 / colors.length;
  return colors.map((color, index) => (
    <path key={color} fill={color} d={`M${index * width} 0h${width}v15h-${width}z`} />
  ));
}

export function NordicCross({ field, cross }: { field: string; cross: string }) {
  return (
    <>
      <Field color={field} />
      <path fill={cross} d="M5.5 0h3v15h-3zM0 6h20v3H0z" />
    </>
  );
}

interface Spot {
  color: string;
  x?: number;
  y?: number;
  r: number;
}

export function Disc({ color, x = 10, y = 7.5, r }: Spot) {
  return <circle cx={x} cy={y} r={r} fill={color} />;
}

export function Star({ color, x = 10, y = 7.5, r }: Spot) {
  return (
    <path
      fill={color}
      transform={`translate(${x} ${y}) scale(${r})`}
      d="M0-1l.235.676.716.015-.571.433.208.685L0 .4l-.588.409.208-.685-.571-.433.716-.015z"
    />
  );
}

interface CrescentProps extends Spot {
  field: string;
}

export function Crescent({ color, field, x = 10, y = 7.5, r }: CrescentProps) {
  return (
    <>
      <Disc color={color} x={x} y={y} r={r} />
      <Disc color={field} x={x + r * 0.3} y={y} r={r * 0.8} />
    </>
  );
}
