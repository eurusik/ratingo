import { Transform, type TransformFnParams } from 'class-transformer';

export function TrimString(): PropertyDecorator {
  return Transform(({ value }: TransformFnParams): unknown =>
    typeof value === 'string' ? value.trim() : value,
  );
}
