import type { Vertex } from '@/shared/ui/mascot/engine/geometry';
import { trace } from './hurry-trace';

export interface LegDrawing {
  at: number;
  pitch: number;
  limb: readonly Vertex[];
  foot: readonly Vertex[];
  toes: readonly Vertex[];
  instep: readonly Vertex[];
  crease: readonly Vertex[];
  creaseWidth: number;
  sole: Vertex;
  soleLength: number;
  soleHeight: number;
}

const SCALE_X = 4.3;

const SCALE_Y = 4.2;

const place = ([x, y]: Vertex): Vertex => [1262 + (x - 236) * SCALE_X, 2276 + (y - 528) * SCALE_Y];

function draw(drawing: LegDrawing): LegDrawing {
  return {
    ...drawing,
    limb: drawing.limb.map(place),
    foot: drawing.foot.map(place),
    toes: drawing.toes.map(place),
    instep: drawing.instep.map(place),
    crease: drawing.crease.map(place),
    creaseWidth: drawing.creaseWidth * SCALE_Y,
    sole: place(drawing.sole),
    soleLength: drawing.soleLength * SCALE_Y,
    soleHeight: drawing.soleHeight * SCALE_Y,
  };
}

const swingingOut = draw({
  at: 0,
  pitch: -38,
  limb: trace(
    '272 480, 332 488, 400 484, 432 500, 446 530, 450 562, 435 598, 414 606, 395 572, 370 542, 320 532, 271 485',
  ),
  foot: trace(
    '414 606, 418 617, 435 627, 463 616, 492 593, 512 572, 521 550, 505 532, 474 542, 455 562, 445 559, 425 575',
  ),
  toes: trace('494 549, 501 542, 502 532, 509 556, 514 550, 519 543'),
  instep: trace('448 573, 452 567, 457 558'),
  crease: trace('397 480, 427 487, 443 511'),
  creaseWidth: 7,
  sole: [473, 590],
  soleLength: 33,
  soleHeight: 13,
});

const heelDown = draw({
  at: 0.0875,
  pitch: -38,
  limb: trace(
    '270 480, 330 492, 395 500, 425 527, 442 553, 454 585, 440 625, 422 634, 385 592, 345 559, 305 534, 269 487',
  ),
  foot: trace(
    '421 636, 428 647, 447 653, 475 640, 503 616, 522 590, 529 567, 512 549, 482 561, 463 585, 452 583, 430 600',
  ),
  toes: trace('501 569, 506 560, 504 549, 518 573, 524 564, 521 553'),
  instep: trace('456 600, 458 592, 459 580'),
  crease: trace('392 497, 411 507, 428 525'),
  creaseWidth: 7,
  sole: [487, 612],
  soleLength: 36,
  soleHeight: 14,
});

const weightOn = draw({
  at: 0.206,
  pitch: 0,
  limb: trace(
    '270 480, 328 490, 378 498, 400 522, 406 548, 388 598, 360 625, 325 618, 319 590, 329 552, 305 532, 268 487',
  ),
  foot: trace(
    '321 622, 318 633, 328 642, 365 645, 405 645, 435 641, 447 630, 438 613, 415 606, 392 606, 378 602, 350 603',
  ),
  toes: trace('393 620, 408 627, 410 644, 418 616, 432 625, 435 641'),
  instep: trace('374 610, 385 607, 396 603'),
  crease: trace('371 492, 390 502, 404 522'),
  creaseWidth: 7,
  sole: [380, 638],
  soleLength: 34,
  soleHeight: 0,
});

const standing = draw({
  at: 0.35,
  pitch: 0,
  limb: trace(
    '270 478, 326 490, 362 502, 362 530, 352 565, 332 600, 300 625, 272 618, 268 580, 271 535, 271 515, 262 482',
  ),
  foot: trace(
    '267 622, 265 633, 275 642, 308 645, 348 645, 376 641, 384 630, 374 613, 354 606, 335 606, 322 600, 294 602',
  ),
  toes: trace('334 620, 347 627, 348 644, 358 616, 370 625, 373 641'),
  instep: trace('317 610, 327 607, 337 603'),
  crease: trace('366 500, 369 515, 367 531'),
  creaseWidth: 6,
  sole: [325, 638],
  soleLength: 34,
  soleHeight: 0,
});

const pushingOff = draw({
  at: 0.5,
  pitch: 78,
  limb: trace(
    '280 486, 330 502, 318 538, 300 554, 275 569, 242 578, 215 575, 206 552, 213 543, 224 524, 238 503, 255 485',
  ),
  foot: trace(
    '206 551, 193 562, 189 585, 193 610, 203 630, 220 643, 250 641, 256 624, 243 608, 239 590, 234 579, 215 560',
  ),
  toes: trace('219 619, 229 630, 228 644, 236 618, 246 628, 246 643'),
  instep: trace('232 585, 238 584, 242 583'),
  crease: trace('330 505, 326 520, 320 534'),
  creaseWidth: 0,
  sole: [200, 600],
  soleLength: 34,
  soleHeight: 0,
});

const onToes = draw({
  at: 0.5875,
  pitch: 84,
  limb: trace(
    '276 488, 322 504, 302 543, 280 559, 255 570, 222 576, 195 575, 190 548, 202 535, 216 518, 232 503, 250 488',
  ),
  foot: trace(
    '190 543, 176 558, 165 580, 162 605, 165 628, 177 642, 205 640, 217 624, 211 608, 214 590, 209 577, 198 556',
  ),
  toes: trace('184 616, 190 628, 188 644, 200 616, 209 628, 206 642'),
  instep: trace('212 582, 217 582, 221 581'),
  crease: trace('320 510, 312 525, 303 540'),
  creaseWidth: 0,
  sole: [172, 600],
  soleLength: 34,
  soleHeight: 0,
});

const lifting = draw({
  at: 0.69,
  pitch: 80,
  limb: trace(
    '274 488, 324 502, 308 543, 290 555, 265 558, 238 552, 215 560, 205 530, 210 518, 220 508, 232 500, 248 488',
  ),
  foot: trace(
    '198 520, 187 540, 180 565, 180 590, 187 607, 203 618, 220 612, 227 597, 224 583, 229 568, 229 553, 221 530',
  ),
  toes: trace('199 584, 203 600, 196 613, 214 588, 219 600, 216 615'),
  instep: trace('227 552, 232 555, 240 559'),
  crease: trace('322 508, 316 524, 309 540'),
  creaseWidth: 0,
  sole: [190, 575],
  soleLength: 34,
  soleHeight: 0,
});

const swingingThrough = draw({
  at: 0.775,
  pitch: 22,
  limb: trace(
    '272 480, 330 490, 366 500, 387 517, 385 537, 362 558, 325 572, 288 562, 291 548, 297 538, 290 527, 271 485',
  ),
  foot: trace(
    '288 560, 282 570, 288 582, 318 597, 355 612, 382 619, 394 611, 391 592, 375 578, 357 571, 347 560, 321 552',
  ),
  toes: trace('351 583, 360 595, 355 611, 375 589, 382 602, 379 618'),
  instep: trace('339 568, 349 569, 360 569'),
  crease: trace('362 494, 378 502, 390 517'),
  creaseWidth: 0,
  sole: [340, 592],
  soleLength: 34,
  soleHeight: 0,
});

const passingFoot = {
  at: 0.865,
  pitch: -27,
  foot: trace(
    '419 573, 421 583, 437 590, 465 581, 492 567, 512 550, 521 535, 507 518, 482 521, 463 533, 445 543, 425 558',
  ),
  toes: trace('496 534, 506 525, 505 516, 508 543, 516 537, 519 530'),
  instep: trace('447 552, 454 542, 464 531'),
  sole: [465, 575],
  soleLength: 32,
  soleHeight: 0,
} satisfies Partial<LegDrawing>;

const passingBehind = draw({
  ...passingFoot,
  limb: trace(
    '415 465, 440 460, 460 478, 468 495, 468 512, 460 528, 440 560, 420 568, 414 550, 417 530, 412 518, 400 500',
  ),
  crease: trace('405 476, 430 480, 452 492'),
  creaseWidth: 0,
});

const passingInFront = draw({
  ...passingFoot,
  limb: trace(
    '272 480, 336 486, 405 480, 440 488, 462 506, 460 528, 440 560, 420 568, 408 546, 385 535, 325 532, 271 485',
  ),
  crease: trace('402 474, 438 479, 465 504'),
  creaseWidth: 7,
});

const firstHalf = [swingingOut, heelDown, weightOn];

const lastSteps = [pushingOff, onToes, lifting, swingingThrough];

const standingBehind = {
  ...standing,
  limb: [...standing.limb.slice(0, 10), place([286, 510]), place([296, 490])],
};

export const NEAR_LEG = [...firstHalf, standing, ...lastSteps, passingInFront];

export const FAR_LEG = [...firstHalf, standingBehind, ...lastSteps, passingBehind];
