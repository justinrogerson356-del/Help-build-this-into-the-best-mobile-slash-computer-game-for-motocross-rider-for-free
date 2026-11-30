import { useEffect, useState } from 'react';
import { ArrowLeft, Check, Copy, Gamepad2, Sliders, Terminal, Volume2 } from 'lucide-react';
import {
  UNITY_SCRIPT_ARCHITECTURE,
  type ControllerSettings,
  type GraphicsSettings,
} from '../sim/catalog';
import type { BikeGamepadInput, GamepadStatus } from '../sim/BikeGamepadInput';

interface SettingsModalProps {
  controllerSettings: ControllerSettings;
  graphicsSettings: GraphicsSettings;
  inputHub: BikeGamepadInput;
  onChangeController: (next: ControllerSettings) => void;
  onChangeGraphics: (next: GraphicsSettings) => void;
  onClose: () => void;
}

type SettingsTab = 'controller' | 'graphics' | 'unity';

export function SettingsModal({
  controllerSettings,
  graphicsSettings,
  inputHub,
  onChangeController,
  onChangeGraphics,
  onClose,
}: SettingsModalProps) {
  const [tab, setTab] = useState<SettingsTab>('controller');
  const [padStatus, setPadStatus] = useState<GamepadStatus>(() => inputHub.getGamepadStatus());
  const [livePreview, setLivePreview] = useState({ throttle: 0, brake: 0, steer: 0, clutch: 0 });
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);

  useEffect(() => {
    const id = window.setInterval(() => {
      setPadStatus(inputHub.getGamepadStatus());
      const frame = inputHub.poll(controllerSettings);
      setLivePreview({
        throttle: frame.throttle,
        brake: Math.max(frame.frontBrake, frame.rearBrake),
        steer: frame.steer,
        clutch: frame.clutch,
      });
    }, 90);
    return () => window.clearInterval(id);
  }, [inputHub, controllerSettings]);

  const copyUnityList = (idx: number, text: string) => {
    void navigator.clipboard?.writeText(text);
    setCopiedIdx(idx);
    setTimeout(() => setCopiedIdx(null), 1200);
  };

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-[#07090C]/75">
      <div className="w-full max-w-2xl max-h-[86vh] flex flex-col bg-[#0D1117] border border-white/15 rounded-xl shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-white/10">
          <div className="flex items-center gap-3">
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
                Simulator Configuration
              </div>
              <h2 className="font-display text-xl font-bold uppercase text-white">
                Controls, Graphics &amp; Architecture
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-1.5 rounded-md bg-orange-500 hover:bg-orange-400 text-slate-950 font-display font-bold text-xs uppercase transition cursor-pointer"
          >
            Done
          </button>
        </div>

        {/* Tabs */}
        <div className="grid grid-cols-3 border-b border-white/10 bg-[#090C11] text-xs font-semibold">
          <button
            type="button"
            onClick={() => setTab('controller')}
            className={`flex items-center justify-center gap-2 py-2.5 border-b-2 transition cursor-pointer ${
              tab === 'controller' ? 'border-orange-500 text-orange-400 bg-white/5' : 'border-transparent text-slate-400'
            }`}
          >
            <Gamepad2 className="w-4 h-4" />
            <span>Gamepad &amp; Assists</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('graphics')}
            className={`flex items-center justify-center gap-2 py-2.5 border-b-2 transition cursor-pointer ${
              tab === 'graphics' ? 'border-orange-500 text-orange-400 bg-white/5' : 'border-transparent text-slate-400'
            }`}
          >
            <Volume2 className="w-4 h-4" />
            <span>Graphics &amp; Audio</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('unity')}
            className={`flex items-center justify-center gap-2 py-2.5 border-b-2 transition cursor-pointer ${
              tab === 'unity' ? 'border-orange-500 text-orange-400 bg-white/5' : 'border-transparent text-slate-400'
            }`}
          >
            <Terminal className="w-4 h-4" />
            <span>Unity 6 Scripts (17)</span>
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5 text-xs">
          {tab === 'controller' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between rounded-lg bg-[#141A24] border border-white/12 p-3">
                <div>
                  <div className="text-[10px] font-mono-tabular uppercase text-slate-400">
                    Active Input Device
                  </div>
                  <div className="font-display text-sm font-bold text-white">
                    {padStatus.controllerType}
                  </div>
                </div>
                <div className="flex gap-3 font-mono-tabular text-[11px] text-slate-300">
                  <span>THR {Math.round(livePreview.throttle * 100)}%</span>
                  <span>BRK {Math.round(livePreview.brake * 100)}%</span>
                  <span>STR {livePreview.steer.toFixed(2)}</span>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="space-y-1">
                  <div className="flex justify-between font-mono-tabular">
                    <span>Steering Sensitivity</span>
                    <span className="text-orange-400 font-bold">{controllerSettings.sensitivity.toFixed(2)}x</span>
                  </div>
                  <input
                    type="range"
                    min={0.4}
                    max={2.0}
                    step={0.05}
                    value={controllerSettings.sensitivity}
                    onChange={(e) =>
                      onChangeController({ ...controllerSettings, sensitivity: Number(e.target.value) })
                    }
                    className="w-full accent-orange-500 cursor-pointer"
                  />
                </label>

                <label className="space-y-1">
                  <div className="flex justify-between font-mono-tabular">
                    <span>Stick Deadzone</span>
                    <span className="text-orange-400 font-bold">{Math.round(controllerSettings.deadzone * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0.02}
                    max={0.25}
                    step={0.01}
                    value={controllerSettings.deadzone}
                    onChange={(e) =>
                      onChangeController({ ...controllerSettings, deadzone: Number(e.target.value) })
                    }
                    className="w-full accent-orange-500 cursor-pointer"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {(
                  [
                    { key: 'vibration', label: 'Controller Vibration' },
                    { key: 'autoClutch', label: 'Anti-Stall Auto Clutch' },
                    { key: 'autoShift', label: 'Auto Gearbox Shift' },
                  ] as const
                ).map((item) => (
                  <label
                    key={item.key}
                    className="flex items-center justify-between gap-2 rounded-lg bg-white/5 border border-white/10 px-3 py-2.5 cursor-pointer"
                  >
                    <span className="font-medium text-slate-200">{item.label}</span>
                    <input
                      type="checkbox"
                      checked={controllerSettings[item.key]}
                      onChange={(e) =>
                        onChangeController({ ...controllerSettings, [item.key]: e.target.checked })
                      }
                      className="accent-orange-500 w-4 h-4"
                    />
                  </label>
                ))}
              </div>

              <div>
                <div className="text-[11px] font-mono-tabular uppercase text-slate-400 mb-2">
                  DualShock 4 / Xbox / Keyboard Bindings
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono-tabular text-[11px]">
                  {Object.entries(controllerSettings.bindings).map(([action, bind]) => (
                    <div key={action} className="rounded bg-[#141A24] border border-white/10 p-2">
                      <div className="text-slate-400 uppercase text-[10px]">{action}</div>
                      <input
                        type="text"
                        value={bind}
                        onChange={(e) =>
                          onChangeController({
                            ...controllerSettings,
                            bindings: { ...controllerSettings.bindings, [action]: e.target.value },
                          })
                        }
                        className="mt-1 w-full bg-transparent text-slate-100 font-semibold border-b border-white/15 focus:border-orange-500 focus:outline-none"
                      />
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {tab === 'graphics' && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <label className="space-y-1">
                  <span className="text-[11px] font-mono-tabular uppercase text-slate-400">Render Quality</span>
                  <select
                    value={graphicsSettings.quality}
                    onChange={(e) =>
                      onChangeGraphics({
                        ...graphicsSettings,
                        quality: e.target.value as GraphicsSettings['quality'],
                      })
                    }
                    className="w-full rounded-md bg-[#141A24] border border-white/15 px-3 py-2 text-slate-100"
                  >
                    <option value="low">Low (Mobile Battery)</option>
                    <option value="medium">Medium</option>
                    <option value="high">High (PBR + Shadows)</option>
                    <option value="ultra">Ultra</option>
                  </select>
                </label>

                <label className="space-y-1">
                  <div className="flex justify-between font-mono-tabular">
                    <span>Master Audio Volume</span>
                    <span className="text-orange-400 font-bold">{Math.round(graphicsSettings.masterVolume * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={graphicsSettings.masterVolume}
                    onChange={(e) =>
                      onChangeGraphics({ ...graphicsSettings, masterVolume: Number(e.target.value) })
                    }
                    className="w-full accent-orange-500 mt-2 cursor-pointer"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {(
                  [
                    { key: 'particles', label: 'Dirt & Mud Roost' },
                    { key: 'trackDeformation', label: 'Dynamic Rut Carving' },
                    { key: 'audioMuted', label: 'Mute All Audio' },
                  ] as const
                ).map((item) => (
                  <label
                    key={item.key}
                    className="flex items-center justify-between gap-2 rounded-lg bg-white/5 border border-white/10 px-3 py-2.5 cursor-pointer"
                  >
                    <span className="font-medium text-slate-200">{item.label}</span>
                    <input
                      type="checkbox"
                      checked={graphicsSettings[item.key]}
                      onChange={(e) =>
                        onChangeGraphics({ ...graphicsSettings, [item.key]: e.target.checked })
                      }
                      className="accent-orange-500 w-4 h-4"
                    />
                  </label>
                ))}
              </div>
            </div>
          )}

          {tab === 'unity' && (
            <div className="space-y-3">
              <div className="flex items-center gap-2 text-slate-300 bg-[#141A24] border border-white/10 rounded-lg p-3">
                <Sliders className="w-4 h-4 text-orange-400 shrink-0" />
                <span>
                  Web simulation modules in <code className="text-orange-300">src/sim/*</code> mirror the 17-script Unity 6 C# architecture:
                </span>
              </div>
              <div className="space-y-1.5">
                {UNITY_SCRIPT_ARCHITECTURE.map((s, idx) => (
                  <div
                    key={s.name}
                    className="flex items-center justify-between gap-3 rounded-md bg-white/5 border border-white/10 px-3 py-2"
                  >
                    <div>
                      <div className="font-mono-tabular font-bold text-orange-300">{s.name}</div>
                      <div className="text-[11px] text-slate-300">{s.role}</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => copyUnityList(idx, `// ${s.name}\n// ${s.role}`)}
                      className="p-1.5 rounded bg-white/5 hover:bg-white/15 text-slate-300 transition cursor-pointer shrink-0"
                      title="Copy C# module header"
                    >
                      {copiedIdx === idx ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
