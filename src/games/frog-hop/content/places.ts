/**
 * The five stops of the tour. Lanes are listed top to bottom; speeds are px/s
 * and the sign is the direction of travel.
 */
export type PlatformKind = 'log' | 'turtle' | 'lily' | 'floe' | 'croc';
export type VehicleKind = 'car' | 'truck' | 'bus' | 'bike' | 'tractor';
export type ExpressKind = 'fire' | 'plough';
export type Weather = 'petals' | 'lanterns' | 'rain' | 'snow' | 'fireflies';

export interface RiverLane {
  kind: PlatformKind;
  speed: number;
  /** Length of each platform in px. */
  width: number;
  count: number;
  /** How many of the lane's turtle rafts dive. */
  divers?: number;
  /** Replace one of the platforms with a crocodile. */
  croc?: boolean;
}

export interface RoadLane {
  kind: VehicleKind;
  speed: number;
  count: number;
}

export interface Palette {
  bank: string;
  bankDark: string;
  grass: string;
  grassLight: string;
  water: string;
  waterDeep: string;
  ripple: string;
  road: string;
  roadLine: string;
  curb: string;
  flower: string;
  flowerAlt: string;
  /** Wash laid over the finished picture to set the time of day. */
  tint: string;
}

export interface Place {
  id: string;
  name: string;
  when: string;
  weather: Weather;
  palette: Palette;
  river: readonly RiverLane[];
  road: readonly RoadLane[];
  express?: ExpressKind;
  surge?: boolean;
  heron?: boolean;
  /** An alligator sometimes occupies a cove. */
  guards?: boolean;
  night?: boolean;
}

export const PLACES: readonly Place[] = [
  {
    id: 'willow',
    name: 'Willow Pond',
    when: 'A clear morning',
    weather: 'petals',
    palette: {
      bank: '#4f8f3a', bankDark: '#2f6230', grass: '#74b24a', grassLight: '#9ccf5e',
      water: '#2f8f9e', waterDeep: '#17596f', ripple: 'rgba(214,250,240,0.5)',
      road: '#56555c', roadLine: '#f3ead0', curb: '#cdbfa0',
      flower: '#fff2f6', flowerAlt: '#ffd35c', tint: 'rgba(255,236,190,0.07)',
    },
    river: [
      { kind: 'log', speed: 40, width: 190, count: 3 },
      { kind: 'turtle', speed: -44, width: 122, count: 4, divers: 1 },
      { kind: 'log', speed: 56, width: 190, count: 3 },
      { kind: 'turtle', speed: -38, width: 122, count: 4 },
      { kind: 'log', speed: 34, width: 180, count: 3 },
    ],
    road: [
      { kind: 'truck', speed: -54, count: 2 },
      { kind: 'car', speed: 78, count: 2 },
      { kind: 'bus', speed: -48, count: 1 },
      { kind: 'tractor', speed: 42, count: 2 },
    ],
  },
  {
    id: 'lantern',
    name: 'Lantern Quay',
    when: 'Market night is starting',
    weather: 'lanterns',
    palette: {
      bank: '#6d5a52', bankDark: '#463846', grass: '#8a7a5c', grassLight: '#b59a68',
      water: '#3c5f8c', waterDeep: '#27305c', ripple: 'rgba(255,190,130,0.45)',
      road: '#4a4256', roadLine: '#ffd9a0', curb: '#a88a86',
      flower: '#ffb38a', flowerAlt: '#ff7f9d', tint: 'rgba(255,120,70,0.12)',
    },
    river: [
      { kind: 'turtle', speed: 50, width: 122, count: 4, divers: 1 },
      { kind: 'log', speed: -62, width: 170, count: 3 },
      { kind: 'log', speed: 46, width: 160, count: 3, croc: true },
      { kind: 'turtle', speed: -50, width: 84, count: 5, divers: 1 },
      { kind: 'log', speed: 54, width: 170, count: 3 },
    ],
    road: [
      { kind: 'car', speed: 92, count: 2 },
      { kind: 'bike', speed: -150, count: 2 },
      { kind: 'bus', speed: 62, count: 2 },
      { kind: 'car', speed: -80, count: 2 },
    ],
    express: 'fire',
  },
  {
    id: 'marsh',
    name: 'Rainwater Marsh',
    when: 'The sky has opened',
    weather: 'rain',
    palette: {
      bank: '#4a6b4c', bankDark: '#2c4540', grass: '#5f8a58', grassLight: '#86a86a',
      water: '#47706f', waterDeep: '#213f4d', ripple: 'rgba(200,228,226,0.45)',
      road: '#3b434d', roadLine: '#c9d6d8', curb: '#7d8a86',
      flower: '#d8ecff', flowerAlt: '#c79bff', tint: 'rgba(60,90,120,0.16)',
    },
    river: [
      { kind: 'log', speed: -42, width: 170, count: 3, croc: true },
      { kind: 'lily', speed: 28, width: 86, count: 6 },
      { kind: 'log', speed: 58, width: 160, count: 3 },
      { kind: 'lily', speed: -30, width: 86, count: 6 },
      { kind: 'turtle', speed: 44, width: 122, count: 4, divers: 1 },
    ],
    road: [
      { kind: 'truck', speed: 70, count: 2 },
      { kind: 'car', speed: -96, count: 2 },
      { kind: 'car', speed: 66, count: 3 },
      { kind: 'tractor', speed: -46, count: 2 },
    ],
    surge: true,
    guards: true,
  },
  {
    id: 'frost',
    name: 'Frostfall Creek',
    when: 'First snow',
    weather: 'snow',
    palette: {
      bank: '#dfeaf2', bankDark: '#9fb8ce', grass: '#cbdbe8', grassLight: '#f3f8fc',
      water: '#3f7fa8', waterDeep: '#1d4568', ripple: 'rgba(226,246,255,0.55)',
      road: '#5a6472', roadLine: '#f2f7ff', curb: '#b8c9da',
      flower: '#ff6f7d', flowerAlt: '#3f7a5a', tint: 'rgba(150,190,235,0.10)',
    },
    river: [
      { kind: 'floe', speed: 52, width: 130, count: 4 },
      { kind: 'log', speed: -46, width: 170, count: 3 },
      { kind: 'floe', speed: 66, width: 116, count: 4 },
      { kind: 'turtle', speed: -42, width: 122, count: 4, divers: 2 },
      { kind: 'floe', speed: 40, width: 140, count: 3 },
    ],
    road: [
      { kind: 'bus', speed: -68, count: 2 },
      { kind: 'car', speed: 104, count: 2 },
      { kind: 'truck', speed: -60, count: 2 },
      { kind: 'car', speed: 74, count: 3 },
    ],
    express: 'plough',
    guards: true,
  },
  {
    id: 'bayou',
    name: 'Moonlit Bayou',
    when: 'The old heron hunts',
    weather: 'fireflies',
    palette: {
      bank: '#2b5247', bankDark: '#173231', grass: '#356150', grassLight: '#4f8264',
      water: '#1d4666', waterDeep: '#0e2140', ripple: 'rgba(170,215,255,0.4)',
      road: '#2e2f42', roadLine: '#e4dcae', curb: '#66708a',
      flower: '#a8f0d8', flowerAlt: '#ffe78a', tint: 'rgba(14,20,64,0.20)',
    },
    river: [
      { kind: 'log', speed: 48, width: 170, count: 3, croc: true },
      { kind: 'turtle', speed: -52, width: 122, count: 4, divers: 1 },
      { kind: 'lily', speed: 34, width: 76, count: 6 },
      { kind: 'log', speed: -56, width: 170, count: 3, croc: true },
      { kind: 'turtle', speed: 42, width: 122, count: 4, divers: 1 },
    ],
    road: [
      { kind: 'truck', speed: -74, count: 2 },
      { kind: 'bike', speed: 160, count: 2 },
      { kind: 'car', speed: -90, count: 3 },
      { kind: 'bus', speed: 56, count: 2 },
    ],
    heron: true,
    guards: true,
    night: true,
  },
];

export const placeForRound = (round: number): Place =>
  PLACES[(Math.max(1, round) - 1) % PLACES.length];

/** 1 on the first lap of the five places. */
export const tourForRound = (round: number): number =>
  Math.floor((Math.max(1, round) - 1) / PLACES.length) + 1;

export const paceForTour = (tour: number): number => Math.min(1.6, 1 + (tour - 1) * 0.16);
