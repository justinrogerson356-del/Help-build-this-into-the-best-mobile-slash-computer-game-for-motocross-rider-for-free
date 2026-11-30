export type BrandId =
  | 'ktm'
  | 'honda'
  | 'yamaha'
  | 'kawasaki'
  | 'suzuki'
  | 'husqvarna'
  | 'gasgas'
  | 'triumph'
  | 'beta'
  | 'tm';

export type EngineClassId =
  | '50cc'
  | '65cc'
  | '85cc'
  | '125cc_2t'
  | '250cc_2t'
  | '250cc_4t'
  | '450cc_4t';

export type WeatherId = 'clear' | 'overcast' | 'rain' | 'golden_hour';
export type SoilType = 'loam' | 'sand' | 'hardpack' | 'mud' | 'clay';
export type TireCompound = 'soft_sand' | 'intermediate_loam' | 'hardpack';
export type GameModeId = 'career' | 'championship' | 'time_trial' | 'practice' | 'free_ride';
export type CameraMode = 'third_person' | 'close_follow' | 'first_person';

export interface ManufacturerSpec {
  id: BrandId;
  name: string;
  country: string;
  plasticsColor: string;
  secondaryColor: string;
  frameColor: string;
  seatColor: string;
  rimColor: string;
  forkAnodize: string;
  suspensionBrand: string;
  exhaustDefault: string;
  models: Record<EngineClassId, string>;
  chassisAgility: number;
  stabilityBias: number;
}

export interface EngineClassSpec {
  id: EngineClassId;
  label: string;
  shortLabel: string;
  stroke: '2T' | '4T';
  displacementCc: number;
  massKg: number;
  idleRpm: number;
  peakTorqueRpm: number;
  peakPowerRpm: number;
  redlineRpm: number;
  maxTorqueNm: number;
  engineBrakingFactor: number;
  flywheelInertia: number;
  gearRatios: number[];
  primaryDriveRatio: number;
  wheelRadiusM: number;
  wheelieBias: number;
  basePitchHz: number;
}

export interface TrackJumpFeature {
  sNorm: number; // 0..1 along lap
  lengthNorm: number;
  heightM: number;
  name: string;
  type: 'tabletop' | 'double' | 'stepup' | 'whoops' | 'berm_hill';
}

export interface TrackSpec {
  id: string;
  name: string;
  location: string;
  lat: number;
  lng: number;
  soilType: SoilType;
  lengthMeters: number;
  trackWidthM: number;
  defaultLaps: number;
  elevationGainM: number;
  difficulty: 'Amateur' | 'Pro' | 'National';
  signatureFeature: string;
  controlPoints: Array<[number, number]>; // XZ coordinates in meters
  features: TrackJumpFeature[];
}

export interface BikeSetupConfig {
  id: string;
  name: string;
  brandId: BrandId;
  engineClass: EngineClassId;
  plasticsColor: string;
  graphicsKit: 'factory_team' | 'carbon_pro' | 'retro_90s' | 'stealth_matte' | 'neon_sprint';
  exhaustType: 'titanium_pro' | 'carbon_cap' | 'factory_cone' | 'stock_oem';
  rimColor: string;
  tireCompound: TireCompound;
  seatColor: string;
  handlebarType: 'fatbar_black' | 'twinwall_gold' | 'factory_silver' | 'anodized_orange';
  suspensionColor: string;
  forkSpringRate: number; // 0.5..2.5 (1.0 = stock)
  shockSpringRate: number; // 0.5..2.5
  reboundDamping: number; // 0.3..2.5
  compressionDamping: number; // 0.3..2.5
  sprocketRatio: number; // 0.7..1.4 (higher = more acceleration, lower top speed)
}

export interface RiderGearConfig {
  riderName: string;
  riderNumber: string;
  helmetColor: string;
  helmetAccent: string;
  goggleLens: 'iridium_cyan' | 'gold_mirror' | 'smoke_dark' | 'clear_rain';
  jerseyColor: string;
  pantsColor: string;
  bootsColor: string;
  glovesColor: string;
  bodyBuild: 'lean' | 'athletic' | 'heavy';
}

export interface ControllerSettings {
  sensitivity: number; // 0.4..2.0
  deadzone: number; // 0.02..0.25
  vibration: boolean;
  autoClutch: boolean;
  autoShift: boolean;
  cameraMode: CameraMode;
  bindings: {
    throttle: string;
    frontBrake: string;
    rearBrake: string;
    clutch: string;
    shiftUp: string;
    shiftDown: string;
    resetBike: string;
    switchCamera: string;
  };
}

export interface GraphicsSettings {
  quality: 'low' | 'medium' | 'high' | 'ultra';
  particles: boolean;
  trackDeformation: boolean;
  audioMuted: boolean;
  masterVolume: number;
}

export const MANUFACTURERS: ManufacturerSpec[] = [
  {
    id: 'ktm',
    name: 'KTM',
    country: 'Austria',
    plasticsColor: '#F97316',
    secondaryColor: '#1E293B',
    frameColor: '#EA580C',
    seatColor: '#111827',
    rimColor: '#18181B',
    forkAnodize: '#EA580C',
    suspensionBrand: 'WP XACT Air/Coil',
    exhaustDefault: 'titanium_pro',
    chassisAgility: 1.04,
    stabilityBias: 1.0,
    models: {
      '50cc': '50 SX Factory',
      '65cc': '65 SX',
      '85cc': '85 SX 19/16',
      '125cc_2t': '125 SX',
      '250cc_2t': '250 SX',
      '250cc_4t': '250 SX-F',
      '450cc_4t': '450 SX-F Factory Edition',
    },
  },
  {
    id: 'honda',
    name: 'Honda',
    country: 'Japan',
    plasticsColor: '#DC2626',
    secondaryColor: '#F8FAFC',
    frameColor: '#94A3B8',
    seatColor: '#1D4ED8',
    rimColor: '#18181B',
    forkAnodize: '#D97706',
    suspensionBrand: 'Showa 49mm A-Kit',
    exhaustDefault: 'carbon_cap',
    chassisAgility: 1.03,
    stabilityBias: 1.01,
    models: {
      '50cc': 'CRF50F Race',
      '65cc': 'CR65R Concept',
      '85cc': 'CRF150R Expert',
      '125cc_2t': 'CR125R Works',
      '250cc_2t': 'CR250R Two-Stroke',
      '250cc_4t': 'CRF250R',
      '450cc_4t': 'CRF450RWE Works Edition',
    },
  },
  {
    id: 'yamaha',
    name: 'Yamaha',
    country: 'Japan',
    plasticsColor: '#2563EB',
    secondaryColor: '#0F172A',
    frameColor: '#64748B',
    seatColor: '#1E3A8A',
    rimColor: '#1D4ED8',
    forkAnodize: '#CA8A04',
    suspensionBrand: 'KYB SSS Speed Sensitive',
    exhaustDefault: 'titanium_pro',
    chassisAgility: 1.01,
    stabilityBias: 1.05,
    models: {
      '50cc': 'PW50 MX',
      '65cc': 'YZ65',
      '85cc': 'YZ85LW',
      '125cc_2t': 'YZ125',
      '250cc_2t': 'YZ250',
      '250cc_4t': 'YZ250F',
      '450cc_4t': 'YZ450F Monster Energy',
    },
  },
  {
    id: 'kawasaki',
    name: 'Kawasaki',
    country: 'Japan',
    plasticsColor: '#22C55E',
    secondaryColor: '#0F172A',
    frameColor: '#94A3B8',
    seatColor: '#18181B',
    rimColor: '#18181B',
    forkAnodize: '#16A34A',
    suspensionBrand: 'Showa 49mm Coil',
    exhaustDefault: 'titanium_pro',
    chassisAgility: 0.99,
    stabilityBias: 1.06,
    models: {
      '50cc': 'KX50 Mini',
      '65cc': 'KX65',
      '85cc': 'KX85',
      '125cc_2t': 'KX125 SR',
      '250cc_2t': 'KX250 Two-Stroke',
      '250cc_4t': 'KX250',
      '450cc_4t': 'KX450SR Special Racer',
    },
  },
  {
    id: 'suzuki',
    name: 'Suzuki',
    country: 'Japan',
    plasticsColor: '#EAB308',
    secondaryColor: '#1E293B',
    frameColor: '#94A3B8',
    seatColor: '#18181B',
    rimColor: '#18181B',
    forkAnodize: '#CA8A04',
    suspensionBrand: 'Showa BFRC-lite',
    exhaustDefault: 'carbon_cap',
    chassisAgility: 1.06,
    stabilityBias: 0.98,
    models: {
      '50cc': 'JR50 Race',
      '65cc': 'RM65',
      '85cc': 'RM85',
      '125cc_2t': 'RM125',
      '250cc_2t': 'RM250',
      '250cc_4t': 'RM-Z250',
      '450cc_4t': 'RM-Z450',
    },
  },
  {
    id: 'husqvarna',
    name: 'Husqvarna',
    country: 'Sweden',
    plasticsColor: '#F1F5F9',
    secondaryColor: '#1E3A8A',
    frameColor: '#1E3A8A',
    seatColor: '#1E40AF',
    rimColor: '#18181B',
    forkAnodize: '#EAB308',
    suspensionBrand: 'WP XACT Pro',
    exhaustDefault: 'titanium_pro',
    chassisAgility: 1.03,
    stabilityBias: 1.02,
    models: {
      '50cc': 'TC 50',
      '65cc': 'TC 65',
      '85cc': 'TC 85',
      '125cc_2t': 'TC 125',
      '250cc_2t': 'TC 250',
      '250cc_4t': 'FC 250',
      '450cc_4t': 'FC 450 Rockstar Edition',
    },
  },
  {
    id: 'gasgas',
    name: 'GasGas',
    country: 'Spain',
    plasticsColor: '#EF4444',
    secondaryColor: '#18181B',
    frameColor: '#DC2626',
    seatColor: '#DC2626',
    rimColor: '#94A3B8',
    forkAnodize: '#94A3B8',
    suspensionBrand: 'WP XACT',
    exhaustDefault: 'stock_oem',
    chassisAgility: 1.05,
    stabilityBias: 0.99,
    models: {
      '50cc': 'MC 50',
      '65cc': 'MC 65',
      '85cc': 'MC 85',
      '125cc_2t': 'MC 125',
      '250cc_2t': 'MC 250',
      '250cc_4t': 'MC 250F',
      '450cc_4t': 'MC 450F Factory',
    },
  },
  {
    id: 'triumph',
    name: 'Triumph',
    country: 'UK',
    plasticsColor: '#18181B',
    secondaryColor: '#84CC16',
    frameColor: '#94A3B8',
    seatColor: '#18181B',
    rimColor: '#18181B',
    forkAnodize: '#18181B',
    suspensionBrand: 'KYB 48mm Factory',
    exhaustDefault: 'titanium_pro',
    chassisAgility: 1.04,
    stabilityBias: 1.02,
    models: {
      '50cc': 'TF 50-E',
      '65cc': 'TF 65-X',
      '85cc': 'TF 85-X',
      '125cc_2t': 'TF 125-R',
      '250cc_2t': 'TF 250-2T',
      '250cc_4t': 'TF 250-X',
      '450cc_4t': 'TF 450-RC',
    },
  },
  {
    id: 'beta',
    name: 'Beta',
    country: 'Italy',
    plasticsColor: '#B91C1C',
    secondaryColor: '#F8FAFC',
    frameColor: '#DC2626',
    seatColor: '#18181B',
    rimColor: '#18181B',
    forkAnodize: '#94A3B8',
    suspensionBrand: 'KYB Closed Cartridge',
    exhaustDefault: 'factory_cone',
    chassisAgility: 1.0,
    stabilityBias: 1.04,
    models: {
      '50cc': 'RX 50',
      '65cc': 'RX 65',
      '85cc': 'RX 85',
      '125cc_2t': 'RX 125',
      '250cc_2t': 'RX 300 2T',
      '250cc_4t': 'RX 250',
      '450cc_4t': 'RX 450',
    },
  },
  {
    id: 'tm',
    name: 'TM Racing',
    country: 'Italy',
    plasticsColor: '#0EA5E9',
    secondaryColor: '#F8FAFC',
    frameColor: '#CBD5E1',
    seatColor: '#0284C7',
    rimColor: '#0284C7',
    forkAnodize: '#38BDF8',
    suspensionBrand: 'KYB / TM Ohlins Shock',
    exhaustDefault: 'factory_cone',
    chassisAgility: 1.02,
    stabilityBias: 1.03,
    models: {
      '50cc': 'MX 50 Junior',
      '65cc': 'MX 65',
      '85cc': 'MX 85 Junior',
      '125cc_2t': 'MX 125 Fi 2T',
      '250cc_2t': 'MX 250 Fi 2T',
      '250cc_4t': 'MX 250 Fi 4T',
      '450cc_4t': 'MX 450 Fi 4T',
    },
  },
];

export const ENGINE_CLASSES: EngineClassSpec[] = [
  {
    id: '50cc',
    label: '50cc Junior',
    shortLabel: '50cc',
    stroke: '2T',
    displacementCc: 49,
    massKg: 42,
    idleRpm: 2200,
    peakTorqueRpm: 8800,
    peakPowerRpm: 10500,
    redlineRpm: 12200,
    maxTorqueNm: 8.5,
    engineBrakingFactor: 0.25,
    flywheelInertia: 0.16,
    gearRatios: [2.6, 1.85, 1.35, 1.0],
    primaryDriveRatio: 3.4,
    wheelRadiusM: 0.26,
    wheelieBias: 0.45,
    basePitchHz: 115,
  },
  {
    id: '65cc',
    label: '65cc Youth 2T',
    shortLabel: '65cc',
    stroke: '2T',
    displacementCc: 65,
    massKg: 53,
    idleRpm: 2100,
    peakTorqueRpm: 9500,
    peakPowerRpm: 11400,
    redlineRpm: 13200,
    maxTorqueNm: 13.5,
    engineBrakingFactor: 0.28,
    flywheelInertia: 0.18,
    gearRatios: [2.75, 2.15, 1.72, 1.4, 1.16, 0.98],
    primaryDriveRatio: 3.25,
    wheelRadiusM: 0.29,
    wheelieBias: 0.58,
    basePitchHz: 108,
  },
  {
    id: '85cc',
    label: '85cc Supermini 2T',
    shortLabel: '85cc',
    stroke: '2T',
    displacementCc: 85,
    massKg: 68,
    idleRpm: 2000,
    peakTorqueRpm: 9800,
    peakPowerRpm: 11600,
    redlineRpm: 13500,
    maxTorqueNm: 20.5,
    engineBrakingFactor: 0.3,
    flywheelInertia: 0.2,
    gearRatios: [2.65, 2.08, 1.68, 1.38, 1.15, 0.96],
    primaryDriveRatio: 3.1,
    wheelRadiusM: 0.32,
    wheelieBias: 0.72,
    basePitchHz: 98,
  },
  {
    id: '125cc_2t',
    label: '125cc Two-Stroke',
    shortLabel: '125 2T',
    stroke: '2T',
    displacementCc: 125,
    massKg: 92,
    idleRpm: 1900,
    peakTorqueRpm: 9800,
    peakPowerRpm: 11500,
    redlineRpm: 13000,
    maxTorqueNm: 29.0,
    engineBrakingFactor: 0.32,
    flywheelInertia: 0.22,
    gearRatios: [2.42, 1.94, 1.58, 1.32, 1.12, 0.96],
    primaryDriveRatio: 3.05,
    wheelRadiusM: 0.355,
    wheelieBias: 0.85,
    basePitchHz: 88,
  },
  {
    id: '250cc_2t',
    label: '250cc Two-Stroke',
    shortLabel: '250 2T',
    stroke: '2T',
    displacementCc: 249,
    massKg: 97,
    idleRpm: 1750,
    peakTorqueRpm: 7600,
    peakPowerRpm: 9000,
    redlineRpm: 10800,
    maxTorqueNm: 47.0,
    engineBrakingFactor: 0.36,
    flywheelInertia: 0.27,
    gearRatios: [2.15, 1.72, 1.4, 1.17, 0.98],
    primaryDriveRatio: 2.85,
    wheelRadiusM: 0.36,
    wheelieBias: 1.12,
    basePitchHz: 72,
  },
  {
    id: '250cc_4t',
    label: '250cc Four-Stroke',
    shortLabel: '250 4T',
    stroke: '4T',
    displacementCc: 249,
    massKg: 100,
    idleRpm: 1850,
    peakTorqueRpm: 9400,
    peakPowerRpm: 12400,
    redlineRpm: 14000,
    maxTorqueNm: 33.5,
    engineBrakingFactor: 0.68,
    flywheelInertia: 0.29,
    gearRatios: [2.28, 1.82, 1.48, 1.24, 1.05],
    primaryDriveRatio: 3.15,
    wheelRadiusM: 0.36,
    wheelieBias: 0.92,
    basePitchHz: 56,
  },
  {
    id: '450cc_4t',
    label: '450cc Four-Stroke',
    shortLabel: '450 4T',
    stroke: '4T',
    displacementCc: 449,
    massKg: 104,
    idleRpm: 1700,
    peakTorqueRpm: 7200,
    peakPowerRpm: 9600,
    redlineRpm: 11400,
    maxTorqueNm: 54.0,
    engineBrakingFactor: 0.78,
    flywheelInertia: 0.34,
    gearRatios: [2.02, 1.62, 1.32, 1.11, 0.94],
    primaryDriveRatio: 2.75,
    wheelRadiusM: 0.365,
    wheelieBias: 1.24,
    basePitchHz: 44,
  },
];

export const TRACKS: TrackSpec[] = [
  {
    id: 'redbud',
    name: 'RedBud MX',
    location: 'Buchanan, Michigan',
    lat: 41.8482,
    lng: -86.3826,
    soilType: 'loam',
    lengthMeters: 980,
    trackWidthM: 12,
    defaultLaps: 3,
    elevationGainM: 28,
    difficulty: 'National',
    signatureFeature: "LaRocco's Leap 120ft Triple & Deep Michigan Loam",
    controlPoints: [
      [0, -135],
      [75, -135],
      [135, -90],
      [150, -10],
      [105, 60],
      [135, 130],
      [55, 165],
      [-45, 145],
      [-125, 105],
      [-145, 25],
      [-105, -55],
      [-75, -125],
    ],
    features: [
      { sNorm: 0.14, lengthNorm: 0.08, heightM: 6.2, name: "LaRocco's Leap", type: 'double' },
      { sNorm: 0.32, lengthNorm: 0.09, heightM: 4.1, name: 'Ski Jump Tabletop', type: 'tabletop' },
      { sNorm: 0.52, lengthNorm: 0.1, heightM: 3.4, name: 'Sand Rhythm Whoops', type: 'whoops' },
      { sNorm: 0.74, lengthNorm: 0.08, heightM: 5.0, name: 'Godzilla Step-Up', type: 'stepup' },
      { sNorm: 0.9, lengthNorm: 0.07, heightM: 3.2, name: 'Finish Line Boot', type: 'tabletop' },
    ],
  },
  {
    id: 'unadilla',
    name: 'Unadilla MX',
    location: 'New Berlin, New York',
    lat: 42.5966,
    lng: -75.3441,
    soilType: 'clay',
    lengthMeters: 1020,
    trackWidthM: 12,
    defaultLaps: 3,
    elevationGainM: 36,
    difficulty: 'National',
    signatureFeature: 'Gravity Cavity & High-Speed Skyshot',
    controlPoints: [
      [0, -145],
      [90, -140],
      [165, -75],
      [155, 25],
      [85, 85],
      [115, 155],
      [25, 180],
      [-70, 150],
      [-155, 80],
      [-150, -25],
      [-95, -95],
      [-65, -140],
    ],
    features: [
      { sNorm: 0.18, lengthNorm: 0.09, heightM: 5.8, name: 'Skyshot Crest', type: 'stepup' },
      { sNorm: 0.42, lengthNorm: 0.11, heightM: 4.5, name: 'Gravity Cavity Drop', type: 'berm_hill' },
      { sNorm: 0.65, lengthNorm: 0.09, heightM: 3.0, name: 'Wall Jump Rollers', type: 'whoops' },
      { sNorm: 0.86, lengthNorm: 0.08, heightM: 4.2, name: 'Screw U Tabletop', type: 'tabletop' },
    ],
  },
  {
    id: 'glen_helen',
    name: 'Glen Helen Raceway',
    location: 'San Bernardino, California',
    lat: 34.2054,
    lng: -117.3905,
    soilType: 'hardpack',
    lengthMeters: 1120,
    trackWidthM: 14,
    defaultLaps: 3,
    elevationGainM: 52,
    difficulty: 'National',
    signatureFeature: 'Talladega Sweeper & Mt. Saint Helen Climb',
    controlPoints: [
      [0, -160],
      [115, -155],
      [185, -75],
      [175, 45],
      [105, 130],
      [25, 175],
      [-85, 170],
      [-170, 95],
      [-175, -15],
      [-125, -105],
      [-75, -150],
    ],
    features: [
      { sNorm: 0.12, lengthNorm: 0.1, heightM: 6.8, name: 'Talladega Bowl', type: 'berm_hill' },
      { sNorm: 0.35, lengthNorm: 0.12, heightM: 8.5, name: 'Mt. Saint Helen', type: 'stepup' },
      { sNorm: 0.58, lengthNorm: 0.1, heightM: 4.4, name: 'Yamaha Hill', type: 'double' },
      { sNorm: 0.82, lengthNorm: 0.09, heightM: 3.2, name: 'Log Cabin Whoops', type: 'whoops' },
    ],
  },
  {
    id: 'hangtown',
    name: 'Hangtown MX',
    location: 'Rancho Cordova, California',
    lat: 38.5321,
    lng: -121.2248,
    soilType: 'hardpack',
    lengthMeters: 960,
    trackWidthM: 12,
    defaultLaps: 3,
    elevationGainM: 26,
    difficulty: 'Pro',
    signatureFeature: 'Flyin’ Mike Step-Up & Sun-Baked Ruts',
    controlPoints: [
      [0, -130],
      [80, -130],
      [135, -70],
      [130, 15],
      [80, 95],
      [15, 145],
      [-70, 135],
      [-135, 65],
      [-135, -25],
      [-90, -100],
    ],
    features: [
      { sNorm: 0.16, lengthNorm: 0.08, heightM: 4.8, name: "Flyin' Mike Jump", type: 'double' },
      { sNorm: 0.44, lengthNorm: 0.09, heightM: 3.8, name: 'Prairie City Step', type: 'tabletop' },
      { sNorm: 0.68, lengthNorm: 0.1, heightM: 2.9, name: 'Chopped Braking Whoops', type: 'whoops' },
      { sNorm: 0.88, lengthNorm: 0.07, heightM: 3.6, name: 'Paddock Finish', type: 'tabletop' },
    ],
  },
  {
    id: 'washougal',
    name: 'Washougal MX Park',
    location: 'Washougal, Washington',
    lat: 45.6114,
    lng: -122.2998,
    soilType: 'loam',
    lengthMeters: 1000,
    trackWidthM: 12,
    defaultLaps: 3,
    elevationGainM: 44,
    difficulty: 'National',
    signatureFeature: 'Horsepower Hill & Pacific Northwest Timber',
    controlPoints: [
      [0, -140],
      [90, -135],
      [145, -75],
      [145, 30],
      [95, 110],
      [15, 160],
      [-75, 140],
      [-145, 70],
      [-140, -35],
      [-85, -110],
    ],
    features: [
      { sNorm: 0.2, lengthNorm: 0.11, heightM: 7.4, name: 'Horsepower Hill', type: 'stepup' },
      { sNorm: 0.48, lengthNorm: 0.08, heightM: 4.1, name: 'Trees Triple', type: 'double' },
      { sNorm: 0.72, lengthNorm: 0.09, heightM: 3.5, name: 'Creek Bed Rollers', type: 'whoops' },
      { sNorm: 0.9, lengthNorm: 0.07, heightM: 3.4, name: 'Finish Tabletop', type: 'tabletop' },
    ],
  },
  {
    id: 'thunder_valley',
    name: 'Thunder Valley MX',
    location: 'Lakewood, Colorado',
    lat: 39.6713,
    lng: -105.1972,
    soilType: 'clay',
    lengthMeters: 1010,
    trackWidthM: 12,
    defaultLaps: 3,
    elevationGainM: 48,
    difficulty: 'National',
    signatureFeature: 'High-Altitude Foothills & Deep Red Clay Ruts',
    controlPoints: [
      [0, -145],
      [85, -145],
      [155, -80],
      [150, 20],
      [95, 105],
      [20, 165],
      [-80, 145],
      [-145, 75],
      [-145, -30],
      [-85, -115],
    ],
    features: [
      { sNorm: 0.18, lengthNorm: 0.09, heightM: 6.2, name: 'Red Rocks Climb', type: 'stepup' },
      { sNorm: 0.42, lengthNorm: 0.08, heightM: 4.5, name: 'Mile-High Triple', type: 'double' },
      { sNorm: 0.68, lengthNorm: 0.1, heightM: 3.2, name: 'Ridge Rollers', type: 'whoops' },
      { sNorm: 0.89, lengthNorm: 0.07, heightM: 3.8, name: 'Stadium Leap', type: 'tabletop' },
    ],
  },
  {
    id: 'spring_creek',
    name: 'Spring Creek MX',
    location: 'Millville, Minnesota',
    lat: 44.2367,
    lng: -92.2569,
    soilType: 'sand',
    lengthMeters: 1030,
    trackWidthM: 13,
    defaultLaps: 3,
    elevationGainM: 38,
    difficulty: 'National',
    signatureFeature: 'Sand Whoops & Mt. Martin Steep Ascent',
    controlPoints: [
      [0, -145],
      [95, -140],
      [160, -65],
      [145, 35],
      [85, 115],
      [10, 165],
      [-85, 145],
      [-150, 75],
      [-145, -25],
      [-90, -115],
    ],
    features: [
      { sNorm: 0.22, lengthNorm: 0.11, heightM: 4.0, name: 'Millville Sand Whoops', type: 'whoops' },
      { sNorm: 0.48, lengthNorm: 0.1, heightM: 7.2, name: 'Mt. Martin', type: 'stepup' },
      { sNorm: 0.72, lengthNorm: 0.09, heightM: 4.8, name: 'Holy Schmit Double', type: 'double' },
      { sNorm: 0.91, lengthNorm: 0.06, heightM: 3.1, name: 'Finish Table', type: 'tabletop' },
    ],
  },
  {
    id: 'ironman',
    name: 'Ironman Raceway',
    location: 'Crawfordsville, Indiana',
    lat: 39.9698,
    lng: -86.8891,
    soilType: 'loam',
    lengthMeters: 1000,
    trackWidthM: 12,
    defaultLaps: 3,
    elevationGainM: 34,
    difficulty: 'Pro',
    signatureFeature: 'Godzilla Hill & Wide Sweeping Loam Berms',
    controlPoints: [
      [0, -138],
      [85, -135],
      [145, -75],
      [140, 25],
      [90, 105],
      [15, 155],
      [-75, 138],
      [-140, 70],
      [-135, -30],
      [-80, -110],
    ],
    features: [
      { sNorm: 0.17, lengthNorm: 0.09, heightM: 5.5, name: 'Godzilla Hill', type: 'stepup' },
      { sNorm: 0.45, lengthNorm: 0.08, heightM: 4.4, name: 'Indiana Triple', type: 'double' },
      { sNorm: 0.71, lengthNorm: 0.1, heightM: 3.2, name: 'Cornfield Rollers', type: 'whoops' },
      { sNorm: 0.89, lengthNorm: 0.07, heightM: 3.5, name: 'Finish Jump', type: 'tabletop' },
    ],
  },
  {
    id: 'loretta_lynns',
    name: "Loretta Lynn's Ranch",
    location: 'Hurricane Mills, Tennessee',
    lat: 35.9665,
    lng: -87.7728,
    soilType: 'mud',
    lengthMeters: 920,
    trackWidthM: 11,
    defaultLaps: 3,
    elevationGainM: 18,
    difficulty: 'Amateur',
    signatureFeature: 'Ten Commandments Rollers & Deep Ranch Ruts',
    controlPoints: [
      [0, -125],
      [75, -122],
      [125, -65],
      [125, 20],
      [75, 90],
      [10, 135],
      [-70, 120],
      [-125, 55],
      [-125, -30],
      [-75, -100],
    ],
    features: [
      { sNorm: 0.2, lengthNorm: 0.12, heightM: 2.8, name: 'Ten Commandments', type: 'whoops' },
      { sNorm: 0.5, lengthNorm: 0.08, heightM: 3.9, name: 'Storyteller Table', type: 'tabletop' },
      { sNorm: 0.75, lengthNorm: 0.08, heightM: 4.1, name: 'Creek Jump', type: 'double' },
      { sNorm: 0.91, lengthNorm: 0.06, heightM: 2.9, name: 'Ranch Finish', type: 'tabletop' },
    ],
  },
  {
    id: 'fox_raceway',
    name: 'Fox Raceway Pala',
    location: 'Pala, California',
    lat: 33.3627,
    lng: -117.0811,
    soilType: 'sand',
    lengthMeters: 970,
    trackWidthM: 12,
    defaultLaps: 3,
    elevationGainM: 24,
    difficulty: 'Pro',
    signatureFeature: 'SoCal Deep Sand Rhythm & Technical Split Lanes',
    controlPoints: [
      [0, -135],
      [82, -132],
      [138, -70],
      [135, 22],
      [82, 98],
      [12, 148],
      [-75, 135],
      [-138, 65],
      [-135, -28],
      [-82, -105],
    ],
    features: [
      { sNorm: 0.15, lengthNorm: 0.08, heightM: 4.3, name: 'Pala Hip Jump', type: 'double' },
      { sNorm: 0.4, lengthNorm: 0.1, heightM: 3.1, name: 'SoCal Sand Rhythm', type: 'whoops' },
      { sNorm: 0.66, lengthNorm: 0.08, heightM: 4.6, name: 'Valley Step-Up', type: 'stepup' },
      { sNorm: 0.88, lengthNorm: 0.07, heightM: 3.4, name: 'Finish Boot', type: 'tabletop' },
    ],
  },
];

export const WEATHER_CONFIG: Record<
  WeatherId,
  {
    label: string;
    skyTop: string;
    skyHorizon: string;
    fogDensity: number;
    sunColor: string;
    sunIntensity: number;
    gripMultiplier: number;
    roostColor: string;
    mudFactor: number;
  }
> = {
  clear: {
    label: 'Clear Loam',
    skyTop: '#2563EB',
    skyHorizon: '#BAE6FD',
    fogDensity: 0.0018,
    sunColor: '#FFF3D6',
    sunIntensity: 2.3,
    gripMultiplier: 1.0,
    roostColor: '#7C4A26',
    mudFactor: 0.15,
  },
  overcast: {
    label: 'Overcast Hardpack',
    skyTop: '#64748B',
    skyHorizon: '#CBD5E1',
    fogDensity: 0.0026,
    sunColor: '#E2E8F0',
    sunIntensity: 1.5,
    gripMultiplier: 0.92,
    roostColor: '#6B4F3B',
    mudFactor: 0.25,
  },
  rain: {
    label: 'Storm Mudder',
    skyTop: '#334155',
    skyHorizon: '#64748B',
    fogDensity: 0.0038,
    sunColor: '#94A3B8',
    sunIntensity: 1.05,
    gripMultiplier: 0.72,
    roostColor: '#3E2723',
    mudFactor: 0.9,
  },
  golden_hour: {
    label: 'Golden Hour Moto',
    skyTop: '#1E293B',
    skyHorizon: '#FDBA74',
    fogDensity: 0.0021,
    sunColor: '#FFEDD5',
    sunIntensity: 2.4,
    gripMultiplier: 0.97,
    roostColor: '#8B5A2B',
    mudFactor: 0.2,
  },
};

export const DEFAULT_BIKE_SETUP: BikeSetupConfig = {
  id: 'default_ktm_450',
  name: 'Factory 450 SX-F',
  brandId: 'ktm',
  engineClass: '450cc_4t',
  plasticsColor: '#F97316',
  graphicsKit: 'factory_team',
  exhaustType: 'titanium_pro',
  rimColor: '#18181B',
  tireCompound: 'intermediate_loam',
  seatColor: '#111827',
  handlebarType: 'fatbar_black',
  suspensionColor: '#EA580C',
  forkSpringRate: 1.0,
  shockSpringRate: 1.0,
  reboundDamping: 1.0,
  compressionDamping: 1.0,
  sprocketRatio: 1.0,
};

export const DEFAULT_RIDER_GEAR: RiderGearConfig = {
  riderName: 'CHASE REID',
  riderNumber: '23',
  helmetColor: '#F97316',
  helmetAccent: '#F8FAFC',
  goggleLens: 'iridium_cyan',
  jerseyColor: '#1E293B',
  pantsColor: '#0F172A',
  bootsColor: '#F8FAFC',
  glovesColor: '#F97316',
  bodyBuild: 'athletic',
};

export const DEFAULT_CONTROLLER_SETTINGS: ControllerSettings = {
  sensitivity: 1.0,
  deadzone: 0.08,
  vibration: true,
  autoClutch: false,
  autoShift: true,
  cameraMode: 'third_person',
  bindings: {
    throttle: 'R2 / RT / W',
    frontBrake: 'L2 / LT / S',
    rearBrake: 'Circle / B / Space',
    clutch: 'Cross / A / Shift',
    shiftUp: 'Triangle / Y / E',
    shiftDown: 'Square / X / Q',
    resetBike: 'L1 / LB / R',
    switchCamera: 'R1 / RB / C',
  },
};

export const DEFAULT_GRAPHICS_SETTINGS: GraphicsSettings = {
  quality: 'high',
  particles: true,
  trackDeformation: true,
  audioMuted: false,
  masterVolume: 0.65,
};

export function getManufacturer(id: BrandId): ManufacturerSpec {
  return MANUFACTURERS.find((m) => m.id === id) ?? MANUFACTURERS[0];
}

export function getEngineClass(id: EngineClassId): EngineClassSpec {
  return ENGINE_CLASSES.find((e) => e.id === id) ?? ENGINE_CLASSES[ENGINE_CLASSES.length - 1];
}

export function getTrack(id: string): TrackSpec {
  return TRACKS.find((t) => t.id === id) ?? TRACKS[0];
}

export const UNITY_SCRIPT_ARCHITECTURE = [
  { name: 'BikeController.cs', role: 'Core rigidbody motorcycle integrator, lean, wheelie & airborne pitch/yaw.' },
  { name: 'BikeWheel.cs', role: 'Independent front & rear raycast/sphere-cast wheel contact & spin solver.' },
  { name: 'Suspension.cs', role: 'Spring-damper compression, rebound, preload & bottom-out stop.' },
  { name: 'TirePhysics.cs', role: 'Longitudinal/lateral Pacejka-style slip curves across loam, sand, mud & hardpack.' },
  { name: 'BikeEngine.cs', role: '2-stroke powerband & 4-stroke torque curve RPM solver with flywheel inertia.' },
  { name: 'Transmission.cs', role: '4/5/6-speed sequential gearbox, final drive sprocket & manual clutch slip.' },
  { name: 'BikeDamage.cs', role: 'Impact impulse damage to forks, radiator, frame & engine output.' },
  { name: 'RiderController.cs', role: 'Fore/aft weight transfer, cornering lean, scrub & whip angular momentum.' },
  { name: 'RiderAnimation.cs', role: 'Procedural IK hands/feet on bars & pegs plus ragdoll crash transition.' },
  { name: 'BikeCamera.cs', role: 'Exponentially damped 3rd-person, close follow & 1st-person handlebar rig.' },
  { name: 'BikeGamepadInput.cs', role: 'Unity InputSystem DualShock 4 / Xbox bindings, deadzones, sensitivity & haptics.' },
  { name: 'TrackSurface.cs', role: 'Spline heightmap, surface friction map & real-time terrain rut deformation.' },
  { name: 'LapManager.cs', role: 'Gate drop countdown, sector splits, lap validation & AI standings.' },
  { name: 'CustomizationManager.cs', role: 'Runtime mesh/material swapping for 10 brands, graphics kits & rider gear.' },
  { name: 'GameManager.cs', role: 'Career, Championship, Time Trial, Practice & Free Ride state machine.' },
  { name: 'SaveManager.cs', role: 'Local JSON + cloud Firestore rider setups, career & lap record persistence.' },
  { name: 'HUDController.cs', role: 'Zero-GC telemetry readout for RPM, gear, speed, splits & bike health.' },
];
