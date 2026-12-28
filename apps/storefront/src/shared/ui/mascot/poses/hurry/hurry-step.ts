const BOB_HEIGHT = 12;

const LOWEST_AT = 0.17;

export const hipRise = (phase: number) => -BOB_HEIGHT * Math.cos((phase - LOWEST_AT) * Math.PI * 4);
