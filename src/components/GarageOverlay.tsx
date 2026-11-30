import { useState } from 'react';
import { ArrowLeft, Cpu, Palette, Play, Save, Sliders, Sparkles, UserCheck } from 'lucide-react';
import {
  ENGINE_CLASSES,
  MANUFACTURERS,
  WEATHER_CONFIG,
  getEngineClass,
  getManufacturer,
  getTrack,
  type BikeSetupConfig,
  type BrandId,
  type RiderGearConfig,
  type TireCompound,
  type WeatherId,
} from '../sim/catalog';

interface GarageOverlayProps {
  bikeSetup: BikeSetupConfig;
  riderGear: RiderGearConfig;
  trackId: string;
  weather: WeatherId;
  lastTopSpeedKmh: number;
  lastAvgWheelSpin: number;
  onChangeBike: (next: BikeSetupConfig) => void;
  onChangeGear: (next: RiderGearConfig) => void;
  onSaveSetup: (setup: BikeSetupConfig) => Promise<void>;
  onClose: () => void;
  onRideNow: () => void;
}

type GarageTab = 'machine' | 'parts' | 'rider' | 'tuning' | 'engineer';

interface EngineerRecommendation {
  diagnosis?: string;
  ridingTip?: string;
  recommendedSetup?: {
    forkSpringRate?: number;
    shockSpringRate?: number;
    reboundDamping?: number;
    compressionDamping?: number;
    sprocketRatio?: number;
    tireCompound?: TireCompound;
  };
}

const PLASTICS_SWATCHES = [
  '#F97316',
  '#DC2626',
  '#2563EB',
  '#22C55E',
  '#EAB308',
  '#F1F5F9',
  '#18181B',
  '#0EA5E9',
  '#84CC16',
];

export function GarageOverlay({
  bikeSetup,
  riderGear,
  trackId,
  weather,
  lastTopSpeedKmh,
  lastAvgWheelSpin,
  onChangeBike,
  onChangeGear,
  onSaveSetup,
  onClose,
  onRideNow,
}: GarageOverlayProps) {
  const [tab, setTab] = useState<GarageTab>('machine');
  const [saving, setSaving] = useState(false);
  const [saveNotice, setSaveNotice] = useState<string | null>(null);
  const [riderIssue, setRiderIssue] = useState('Bike washes front end in rutted berms and bottoms forks on big triples.');
  const [engineerLoading, setEngineerLoading] = useState(false);
  const [engineerError, setEngineerError] = useState<string | null>(null);
  const [engineerResult, setEngineerResult] = useState<EngineerRecommendation | null>(null);

  const brand = getManufacturer(bikeSetup.brandId);
  const engine = getEngineClass(bikeSetup.engineClass);
  const track = getTrack(trackId);

  const selectBrand = (brandId: BrandId) => {
    const m = getManufacturer(brandId);
    onChangeBike({
      ...bikeSetup,
      brandId,
      name: `${m.name} ${m.models[bikeSetup.engineClass]}`,
      plasticsColor: m.plasticsColor,
      seatColor: m.seatColor,
      rimColor: m.rimColor,
      suspensionColor: m.forkAnodize,
      exhaustType: m.exhaustDefault as BikeSetupConfig['exhaustType'],
    });
  };

  const handleSave = async () => {
    setSaving(true);
    setSaveNotice(null);
    try {
      await onSaveSetup(bikeSetup);
      setSaveNotice('Build saved to local garage & cloud profile.');
    } catch (err) {
      setSaveNotice(err instanceof Error ? err.message : 'Saved locally.');
    } finally {
      setSaving(false);
    }
  };

  const askEngineer = async () => {
    setEngineerLoading(true);
    setEngineerError(null);
    try {
      const res = await fetch('/api/engineer/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          brandName: `${brand.name} ${brand.models[bikeSetup.engineClass]}`,
          engineClass: engine.label,
          trackName: track.name,
          soilType: track.soilType,
          weather: WEATHER_CONFIG[weather].label,
          forkSpringRate: bikeSetup.forkSpringRate,
          shockSpringRate: bikeSetup.shockSpringRate,
          reboundDamping: bikeSetup.reboundDamping,
          compressionDamping: bikeSetup.compressionDamping,
          sprocketRatio: bikeSetup.sprocketRatio,
          tireCompound: bikeSetup.tireCompound,
          riderIssue,
          telemetrySummary: {
            topSpeedKmh: Math.round(lastTopSpeedKmh),
            wheelSpinRatio: Number(lastAvgWheelSpin.toFixed(2)),
          },
        }),
      });
      const json = (await res.json()) as EngineerRecommendation & { error?: string };
      if (!res.ok) {
        throw new Error(json.error ?? 'AI Race Engineer unavailable.');
      }
      setEngineerResult(json);
    } catch (err) {
      setEngineerError(err instanceof Error ? err.message : 'Failed to reach AI Race Engineer.');
    } finally {
      setEngineerLoading(false);
    }
  };

  const applyRecommendedTune = () => {
    const rec = engineerResult?.recommendedSetup;
    if (!rec) return;
    onChangeBike({
      ...bikeSetup,
      forkSpringRate: Number((rec.forkSpringRate ?? bikeSetup.forkSpringRate).toFixed(2)),
      shockSpringRate: Number((rec.shockSpringRate ?? bikeSetup.shockSpringRate).toFixed(2)),
      reboundDamping: Number((rec.reboundDamping ?? bikeSetup.reboundDamping).toFixed(2)),
      compressionDamping: Number((rec.compressionDamping ?? bikeSetup.compressionDamping).toFixed(2)),
      sprocketRatio: Number((rec.sprocketRatio ?? bikeSetup.sprocketRatio).toFixed(2)),
      tireCompound: rec.tireCompound ?? bikeSetup.tireCompound,
    });
    setSaveNotice('AI suspension & gearing tune applied to 3D rig.');
  };

  return (
    <div className="fixed inset-0 z-30 pointer-events-none flex flex-col md:flex-row justify-between p-4 md:p-6 gap-4">
      {/* Left Docked Configurator Drawer (Right 60% remains open for dragging 3D bike) */}
      <div className="pointer-events-auto w-full md:w-[440px] max-h-[82vh] md:max-h-full flex flex-col bg-[#0D1117]/94 border border-white/14 rounded-xl shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-white/10">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-md bg-white/5 hover:bg-white/15 text-slate-200 transition cursor-pointer"
              aria-label="Back"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div>
              <div className="text-[10px] font-mono-tabular uppercase tracking-widest text-orange-400">
                Paddock Garage · Drag Bike to Orbit
              </div>
              <h2 className="font-display text-lg font-bold uppercase text-white leading-tight">
                {brand.name} {brand.models[bikeSetup.engineClass]}
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-white/10 hover:bg-white/20 text-xs font-semibold text-slate-100 transition cursor-pointer disabled:opacity-50"
          >
            <Save className="w-3.5 h-3.5 text-orange-400" />
            <span>{saving ? 'Saving' : 'Save'}</span>
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="grid grid-cols-5 border-b border-white/10 bg-[#0A0D12] text-[11px] font-semibold">
          {(
            [
              { id: 'machine', label: 'Bike', Icon: Cpu },
              { id: 'parts', label: 'Parts', Icon: Palette },
              { id: 'rider', label: 'Rider', Icon: UserCheck },
              { id: 'tuning', label: 'Tune', Icon: Sliders },
              { id: 'engineer', label: 'Engineer', Icon: Sparkles },
            ] as const
          ).map(({ id, label, Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`flex flex-col items-center gap-1 py-2.5 border-b-2 transition cursor-pointer ${
                tab === id
                  ? 'border-orange-500 text-orange-400 bg-white/5'
                  : 'border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{label}</span>
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4 text-xs">
          {saveNotice && (
            <div className="bg-emerald-950/80 border border-emerald-500/40 text-emerald-200 rounded-md px-3 py-2">
              {saveNotice}
            </div>
          )}

          {tab === 'machine' && (
            <div className="space-y-4">
              <div>
                <div className="text-[11px] font-mono-tabular uppercase text-slate-400 mb-2">
                  Factory Manufacturer (10 Brands)
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {MANUFACTURERS.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => selectBrand(m.id)}
                      className={`flex items-center justify-between px-3 py-2 rounded-md border text-left transition cursor-pointer ${
                        bikeSetup.brandId === m.id
                          ? 'border-orange-500 bg-orange-500/15 text-white'
                          : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'
                      }`}
                    >
                      <span className="font-semibold">{m.name}</span>
                      <span
                        className="w-3 h-3 rounded-sm border border-white/25"
                        style={{ backgroundColor: m.plasticsColor }}
                      />
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="text-[11px] font-mono-tabular uppercase text-slate-400 mb-2">
                  Engine Displacement &amp; Stroke (7 Classes)
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {ENGINE_CLASSES.map((ec) => (
                    <button
                      key={ec.id}
                      type="button"
                      onClick={() =>
                        onChangeBike({
                          ...bikeSetup,
                          engineClass: ec.id,
                          name: `${brand.name} ${brand.models[ec.id]}`,
                        })
                      }
                      className={`px-3 py-2 rounded-md border text-left transition cursor-pointer ${
                        bikeSetup.engineClass === ec.id
                          ? 'border-orange-500 bg-orange-500/15 text-white'
                          : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'
                      }`}
                    >
                      <div className="font-display font-bold text-xs">{ec.label}</div>
                      <div className="text-[10px] font-mono-tabular text-slate-400">
                        {ec.maxTorqueNm} Nm · {ec.massKg} kg
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              <div className="rounded-lg bg-white/5 border border-white/10 p-3 space-y-1 font-mono-tabular text-[11px]">
                <div className="text-slate-200 font-semibold">{brand.suspensionBrand}</div>
                <div className="text-slate-400">
                  Peak Torque {engine.peakTorqueRpm} RPM · Redline {engine.redlineRpm} RPM · {engine.gearRatios.length}-Speed
                </div>
              </div>
            </div>
          )}

          {tab === 'parts' && (
            <div className="space-y-4">
              <div>
                <label className="block text-[11px] font-mono-tabular uppercase text-slate-400 mb-1.5">
                  Plastics Colorway
                </label>
                <div className="flex flex-wrap gap-2">
                  {PLASTICS_SWATCHES.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => onChangeBike({ ...bikeSetup, plasticsColor: hex })}
                      className={`w-7 h-7 rounded-md border-2 transition cursor-pointer ${
                        bikeSetup.plasticsColor.toLowerCase() === hex.toLowerCase()
                          ? 'border-white scale-110'
                          : 'border-white/20'
                      }`}
                      style={{ backgroundColor: hex }}
                      aria-label={`Color ${hex}`}
                    />
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="text-[11px] font-mono-tabular uppercase text-slate-400">Graphics Kit</span>
                  <select
                    value={bikeSetup.graphicsKit}
                    onChange={(e) =>
                      onChangeBike({
                        ...bikeSetup,
                        graphicsKit: e.target.value as BikeSetupConfig['graphicsKit'],
                      })
                    }
                    className="w-full rounded-md bg-[#161C26] border border-white/15 px-2.5 py-2 text-slate-100"
                  >
                    <option value="factory_team">Factory Team</option>
                    <option value="carbon_pro">Carbon Pro</option>
                    <option value="retro_90s">Retro 90s</option>
                    <option value="stealth_matte">Stealth Matte</option>
                    <option value="neon_sprint">Neon Sprint</option>
                  </select>
                </label>

                <label className="block space-y-1">
                  <span className="text-[11px] font-mono-tabular uppercase text-slate-400">Exhaust System</span>
                  <select
                    value={bikeSetup.exhaustType}
                    onChange={(e) =>
                      onChangeBike({
                        ...bikeSetup,
                        exhaustType: e.target.value as BikeSetupConfig['exhaustType'],
                      })
                    }
                    className="w-full rounded-md bg-[#161C26] border border-white/15 px-2.5 py-2 text-slate-100"
                  >
                    <option value="titanium_pro">Titanium Pro</option>
                    <option value="carbon_cap">Carbon End-Cap</option>
                    <option value="factory_cone">Factory Works Cone</option>
                    <option value="stock_oem">Stock OEM</option>
                  </select>
                </label>

                <label className="block space-y-1">
                  <span className="text-[11px] font-mono-tabular uppercase text-slate-400">Tire Compound</span>
                  <select
                    value={bikeSetup.tireCompound}
                    onChange={(e) =>
                      onChangeBike({
                        ...bikeSetup,
                        tireCompound: e.target.value as TireCompound,
                      })
                    }
                    className="w-full rounded-md bg-[#161C26] border border-white/15 px-2.5 py-2 text-slate-100"
                  >
                    <option value="soft_sand">Soft / Sand Paddle</option>
                    <option value="intermediate_loam">Intermediate Loam</option>
                    <option value="hardpack">Hardpack MX</option>
                  </select>
                </label>

                <label className="block space-y-1">
                  <span className="text-[11px] font-mono-tabular uppercase text-slate-400">Handlebar</span>
                  <select
                    value={bikeSetup.handlebarType}
                    onChange={(e) =>
                      onChangeBike({
                        ...bikeSetup,
                        handlebarType: e.target.value as BikeSetupConfig['handlebarType'],
                      })
                    }
                    className="w-full rounded-md bg-[#161C26] border border-white/15 px-2.5 py-2 text-slate-100"
                  >
                    <option value="fatbar_black">Fatbar Black</option>
                    <option value="twinwall_gold">Twinwall Gold</option>
                    <option value="factory_silver">Factory Silver</option>
                    <option value="anodized_orange">Anodized Orange</option>
                  </select>
                </label>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <label className="space-y-1">
                  <span className="text-[10px] font-mono-tabular text-slate-400">Rims</span>
                  <input
                    type="color"
                    value={bikeSetup.rimColor}
                    onChange={(e) => onChangeBike({ ...bikeSetup, rimColor: e.target.value })}
                    className="w-full h-8 rounded bg-transparent border border-white/15 cursor-pointer"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[10px] font-mono-tabular text-slate-400">Seat Cover</span>
                  <input
                    type="color"
                    value={bikeSetup.seatColor}
                    onChange={(e) => onChangeBike({ ...bikeSetup, seatColor: e.target.value })}
                    className="w-full h-8 rounded bg-transparent border border-white/15 cursor-pointer"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[10px] font-mono-tabular text-slate-400">Fork Anodize</span>
                  <input
                    type="color"
                    value={bikeSetup.suspensionColor}
                    onChange={(e) => onChangeBike({ ...bikeSetup, suspensionColor: e.target.value })}
                    className="w-full h-8 rounded bg-transparent border border-white/15 cursor-pointer"
                  />
                </label>
              </div>
            </div>
          )}

          {tab === 'rider' && (
            <div className="space-y-3.5">
              <div className="grid grid-cols-3 gap-2.5">
                <label className="col-span-2 space-y-1">
                  <span className="text-[11px] font-mono-tabular uppercase text-slate-400">Rider Name</span>
                  <input
                    type="text"
                    maxLength={24}
                    value={riderGear.riderName}
                    onChange={(e) => onChangeGear({ ...riderGear, riderName: e.target.value.toUpperCase() })}
                    className="w-full rounded-md bg-[#161C26] border border-white/15 px-3 py-2 text-slate-100 font-semibold"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] font-mono-tabular uppercase text-slate-400">Number</span>
                  <input
                    type="text"
                    maxLength={3}
                    value={riderGear.riderNumber}
                    onChange={(e) =>
                      onChangeGear({
                        ...riderGear,
                        riderNumber: e.target.value.replace(/[^0-9]/g, '').slice(0, 3) || '1',
                      })
                    }
                    className="w-full rounded-md bg-[#161C26] border border-white/15 px-3 py-2 text-slate-100 font-mono-tabular font-bold"
                  />
                </label>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <label className="space-y-1">
                  <span className="text-[11px] font-mono-tabular uppercase text-slate-400">Goggle Lens</span>
                  <select
                    value={riderGear.goggleLens}
                    onChange={(e) =>
                      onChangeGear({
                        ...riderGear,
                        goggleLens: e.target.value as RiderGearConfig['goggleLens'],
                      })
                    }
                    className="w-full rounded-md bg-[#161C26] border border-white/15 px-2.5 py-2 text-slate-100"
                  >
                    <option value="iridium_cyan">Iridium Cyan</option>
                    <option value="gold_mirror">Gold Mirror</option>
                    <option value="smoke_dark">Smoke Dark</option>
                    <option value="clear_rain">Clear Mud Lens</option>
                  </select>
                </label>

                <label className="space-y-1">
                  <span className="text-[11px] font-mono-tabular uppercase text-slate-400">Body Build</span>
                  <select
                    value={riderGear.bodyBuild}
                    onChange={(e) =>
                      onChangeGear({
                        ...riderGear,
                        bodyBuild: e.target.value as RiderGearConfig['bodyBuild'],
                      })
                    }
                    className="w-full rounded-md bg-[#161C26] border border-white/15 px-2.5 py-2 text-slate-100"
                  >
                    <option value="lean">Lean</option>
                    <option value="athletic">Athletic</option>
                    <option value="heavy">Heavy</option>
                  </select>
                </label>
              </div>

              <div className="grid grid-cols-5 gap-2">
                {(
                  [
                    ['Helmet', 'helmetColor'],
                    ['Jersey', 'jerseyColor'],
                    ['Pants', 'pantsColor'],
                    ['Boots', 'bootsColor'],
                    ['Gloves', 'glovesColor'],
                  ] as const
                ).map(([label, key]) => (
                  <label key={key} className="space-y-1 text-center">
                    <span className="text-[10px] font-mono-tabular text-slate-400 block">{label}</span>
                    <input
                      type="color"
                      value={riderGear[key]}
                      onChange={(e) => onChangeGear({ ...riderGear, [key]: e.target.value })}
                      className="w-full h-8 rounded bg-transparent border border-white/15 cursor-pointer"
                    />
                  </label>
                ))}
              </div>
            </div>
          )}

          {tab === 'tuning' && (
            <div className="space-y-3.5">
              {(
                [
                  { key: 'forkSpringRate', label: 'Front Fork Spring Rate', min: 0.6, max: 2.0, step: 0.05 },
                  { key: 'shockSpringRate', label: 'Rear Shock Spring Rate', min: 0.6, max: 2.0, step: 0.05 },
                  { key: 'compressionDamping', label: 'Compression Clickers', min: 0.4, max: 2.0, step: 0.05 },
                  { key: 'reboundDamping', label: 'Rebound Damping', min: 0.4, max: 2.0, step: 0.05 },
                  { key: 'sprocketRatio', label: 'Final Drive Sprocket Ratio', min: 0.75, max: 1.35, step: 0.02 },
                ] as const
              ).map((s) => (
                <label key={s.key} className="block space-y-1">
                  <div className="flex justify-between font-mono-tabular text-[11px]">
                    <span className="text-slate-300">{s.label}</span>
                    <span className="text-orange-400 font-bold">{bikeSetup[s.key].toFixed(2)}x</span>
                  </div>
                  <input
                    type="range"
                    min={s.min}
                    max={s.max}
                    step={s.step}
                    value={bikeSetup[s.key]}
                    onChange={(e) =>
                      onChangeBike({
                        ...bikeSetup,
                        [s.key]: Number(e.target.value),
                      })
                    }
                    className="w-full accent-orange-500 cursor-pointer"
                  />
                </label>
              ))}
              <div className="text-[11px] text-slate-400 bg-white/5 rounded p-2.5">
                Higher sprocket ratio increases corner-exit torque and wheelie snap; lower ratio raises long straightaway top speed.
              </div>
            </div>
          )}

          {tab === 'engineer' && (
            <div className="space-y-3">
              <div className="text-[11px] text-slate-300 leading-relaxed">
                Describe how the bike handles on <span className="text-orange-400 font-semibold">{track.name}</span> ({track.soilType}) and your Factory Race Engineer will calculate suspension clickers, tire compound, and gearing.
              </div>
              <textarea
                rows={3}
                value={riderIssue}
                onChange={(e) => setRiderIssue(e.target.value)}
                className="w-full rounded-md bg-[#161C26] border border-white/15 p-2.5 text-slate-100 text-xs focus:outline-none focus:border-orange-500"
                placeholder="Describe bottoming out, headshake, wheelspin, or gearing issues..."
              />
              <button
                type="button"
                onClick={askEngineer}
                disabled={engineerLoading}
                className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-orange-500 hover:bg-orange-400 text-slate-950 font-display font-bold uppercase tracking-wider transition cursor-pointer disabled:opacity-60"
              >
                <Sparkles className="w-4 h-4" />
                <span>{engineerLoading ? 'Analyzing Telemetry...' : 'Analyze Setup & Telemetry'}</span>
              </button>

              {engineerError && (
                <div className="bg-rose-950/80 border border-rose-500/40 text-rose-200 rounded-md p-2.5">
                  {engineerError}
                </div>
              )}

              {engineerResult && (
                <div className="rounded-lg bg-[#141A24] border border-orange-500/35 p-3 space-y-2.5">
                  <div className="font-display font-bold uppercase text-orange-400 text-xs">
                    Engineering Diagnosis
                  </div>
                  <p className="text-slate-200 leading-relaxed">{engineerResult.diagnosis}</p>
                  {engineerResult.ridingTip && (
                    <p className="text-slate-300 italic border-l-2 border-slate-500 pl-2">
                      Tip: {engineerResult.ridingTip}
                    </p>
                  )}
                  {engineerResult.recommendedSetup && (
                    <button
                      type="button"
                      onClick={applyRecommendedTune}
                      className="w-full py-2 px-3 rounded bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-display font-bold uppercase tracking-wider text-xs transition cursor-pointer"
                    >
                      Apply Recommended Tune to Bike
                    </button>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-3.5 border-t border-white/10 bg-[#0A0D12] flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg bg-white/8 hover:bg-white/15 text-slate-200 font-semibold text-xs transition cursor-pointer"
          >
            Back
          </button>
          <button
            type="button"
            onClick={onRideNow}
            className="flex-1 flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-orange-500 hover:bg-orange-400 text-slate-950 font-display font-bold uppercase tracking-wider text-xs transition cursor-pointer"
          >
            <Play className="w-3.5 h-3.5 fill-slate-950" />
            <span>Take to Track</span>
          </button>
        </div>
      </div>
    </div>
  );
}
