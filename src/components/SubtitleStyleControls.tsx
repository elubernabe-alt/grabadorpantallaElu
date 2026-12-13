import React from 'react';
import { AlignCenter, AlignLeft, AlignRight } from 'lucide-react';
import {
  SubtitleAlign,
  SubtitleAnimation,
  SubtitleFontFamily,
  SubtitleHighlightMode,
  SubtitlePositionPreset,
  SubtitleStyle,
} from '../types/studio';

interface SubtitleStyleControlsProps {
  style: SubtitleStyle;
  onChange: (updater: (prev: SubtitleStyle) => SubtitleStyle) => void;
  compact?: boolean;
}

const FONT_OPTIONS: Array<{ value: SubtitleFontFamily; label: string }> = [
  { value: 'Plus Jakarta Sans', label: 'Plus Jakarta Sans' },
  { value: 'Montserrat', label: 'Montserrat' },
  { value: 'Bebas Neue', label: 'Bebas Neue (Impacto)' },
  { value: 'Oswald', label: 'Oswald (Condensada)' },
  { value: 'Playfair Display', label: 'Playfair Display (Serif)' },
  { value: 'JetBrains Mono', label: 'JetBrains Mono (Código)' },
  { value: 'DM Sans', label: 'DM Sans' },
];

const STYLE_PRESETS: Array<{
  name: string;
  patch: Partial<SubtitleStyle>;
}> = [
  {
    name: 'Clásico',
    patch: {
      fontFamily: 'Plus Jakarta Sans',
      fontWeight: 700,
      uppercase: false,
      textColor: '#FFFFFF',
      gradientEnabled: false,
      outlineEnabled: true,
      outlineColor: '#000000',
      outlineWidth: 4,
      shadowEnabled: true,
      effect3dEnabled: false,
      highlightMode: 'box',
      highlightColor: '#0B0D11',
      highlightOpacity: 72,
      animation: 'fade',
    },
  },
  {
    name: 'Impacto 3D',
    patch: {
      fontFamily: 'Bebas Neue',
      fontWeight: 700,
      uppercase: true,
      textColor: '#FACC15',
      gradientEnabled: true,
      gradientFrom: '#FDE047',
      gradientTo: '#F97316',
      gradientAngle: 180,
      outlineEnabled: true,
      outlineColor: '#09090B',
      outlineWidth: 5,
      shadowEnabled: true,
      effect3dEnabled: true,
      effect3dDepth: 6,
      effect3dColor: '#7C2D12',
      highlightMode: 'none',
      animation: 'pop',
    },
  },
  {
    name: 'Karaoke',
    patch: {
      fontFamily: 'Montserrat',
      fontWeight: 900,
      uppercase: true,
      textColor: '#FFFFFF',
      gradientEnabled: false,
      gradientFrom: '#38BDF8',
      outlineEnabled: true,
      outlineColor: '#000000',
      outlineWidth: 5,
      shadowEnabled: true,
      effect3dEnabled: false,
      highlightMode: 'word',
      highlightColor: '#0284C7',
      highlightOpacity: 90,
      animation: 'karaoke',
    },
  },
  {
    name: 'Neón',
    patch: {
      fontFamily: 'Oswald',
      fontWeight: 700,
      uppercase: false,
      textColor: '#38BDF8',
      gradientEnabled: true,
      gradientFrom: '#38BDF8',
      gradientTo: '#F472B6',
      gradientAngle: 90,
      outlineEnabled: true,
      outlineColor: '#0F172A',
      outlineWidth: 3,
      shadowEnabled: true,
      shadowColor: '#38BDF8',
      shadowBlur: 18,
      effect3dEnabled: true,
      effect3dDepth: 4,
      effect3dColor: '#1E1B4B',
      highlightMode: 'pill',
      highlightColor: '#090D16',
      highlightOpacity: 82,
      animation: 'slide-up',
    },
  },
];

const SWATCHES = ['#FFFFFF', '#FACC15', '#38BDF8', '#34D399', '#F472B6', '#FB7185', '#0B0D11'];

export const SubtitleStyleControls: React.FC<SubtitleStyleControlsProps> = ({
  style,
  onChange,
  compact = false,
}) => {
  const applyPositionPreset = (preset: SubtitlePositionPreset) => {
    const posY = preset === 'top' ? 12 : preset === 'center' ? 50 : 86;
    onChange((prev) => ({ ...prev, positionPreset: preset, posY }));
  };

  return (
    <div className={compact ? 'space-y-4' : 'space-y-5'}>
      {/* Presets */}
      <section className="space-y-2">
        <span className="text-xs font-medium text-slate-300 block">Estilos rápidos</span>
        <div className="grid grid-cols-4 gap-1.5">
          {STYLE_PRESETS.map((preset) => (
            <button
              key={preset.name}
              type="button"
              onClick={() => onChange((prev) => ({ ...prev, ...preset.patch }))}
              className="py-1.5 px-1.5 rounded-md bg-[#0B0D11] hover:bg-white/[0.08] border border-white/10 text-[11px] font-medium text-slate-200 transition-colors cursor-pointer whitespace-nowrap truncate"
            >
              {preset.name}
            </button>
          ))}
        </div>
      </section>

      <div className="h-px bg-white/[0.07]" />

      {/* Position & Alignment */}
      <section className="space-y-3">
        <h4 className="text-xs font-semibold text-slate-200">Posición y alineación</h4>
        <div className="grid grid-cols-3 gap-1.5">
          {(
            [
              { id: 'top', label: 'Superior' },
              { id: 'center', label: 'Centro' },
              { id: 'bottom', label: 'Inferior' },
            ] as Array<{ id: SubtitlePositionPreset; label: string }>
          ).map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => applyPositionPreset(p.id)}
              className={`py-1.5 rounded-md text-xs font-medium border transition-colors cursor-pointer ${
                style.positionPreset === p.id
                  ? 'bg-sky-500/15 border-sky-400 text-sky-200'
                  : 'bg-[#0B0D11] border-white/10 text-slate-400 hover:text-slate-200'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-2 gap-3">
          <RangeRow
            label="Posición X"
            valueText={`${style.posX}%`}
            min={10}
            max={90}
            value={style.posX}
            onChange={(v) => onChange((prev) => ({ ...prev, posX: v }))}
          />
          <RangeRow
            label="Posición Y"
            valueText={`${style.posY}%`}
            min={8}
            max={92}
            value={style.posY}
            onChange={(v) => onChange((prev) => ({ ...prev, posY: v }))}
          />
        </div>

        <div className="flex items-center gap-3">
          <div className="flex-1">
            <RangeRow
              label="Ancho máx."
              valueText={`${style.maxWidthPct}%`}
              min={40}
              max={95}
              value={style.maxWidthPct}
              onChange={(v) => onChange((prev) => ({ ...prev, maxWidthPct: v }))}
            />
          </div>
          <div className="flex items-center gap-1 p-1 rounded-lg bg-[#0B0D11] border border-white/10 shrink-0">
            {(
              [
                { id: 'left', icon: AlignLeft, label: 'Izquierda' },
                { id: 'center', icon: AlignCenter, label: 'Centro' },
                { id: 'right', icon: AlignRight, label: 'Derecha' },
              ] as Array<{ id: SubtitleAlign; icon: React.ComponentType<{ className?: string }>; label: string }>
            ).map((a) => {
              const Icon = a.icon;
              return (
                <button
                  key={a.id}
                  type="button"
                  title={a.label}
                  onClick={() => onChange((prev) => ({ ...prev, align: a.id }))}
                  className={`p-1.5 rounded transition-colors cursor-pointer ${
                    style.align === a.id
                      ? 'bg-sky-500/20 text-sky-300'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                </button>
              );
            })}
          </div>
        </div>
      </section>

      <div className="h-px bg-white/[0.07]" />

      {/* Font, Size & Color */}
      <section className="space-y-3">
        <h4 className="text-xs font-semibold text-slate-200">Tipografía y color</h4>

        <select
          value={style.fontFamily}
          onChange={(e) =>
            onChange((prev) => ({
              ...prev,
              fontFamily: e.target.value as SubtitleFontFamily,
            }))
          }
          className="w-full px-3 py-2 rounded-lg bg-[#0B0D11] border border-white/10 text-xs text-slate-100 focus:border-sky-400 focus:outline-none"
        >
          {FONT_OPTIONS.map((f) => (
            <option key={f.value} value={f.value}>
              {f.label}
            </option>
          ))}
        </select>

        <RangeRow
          label="Tamaño de fuente"
          valueText={`${style.fontSize} px`}
          min={18}
          max={84}
          value={style.fontSize}
          onChange={(v) => onChange((prev) => ({ ...prev, fontSize: v }))}
        />

        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { w: 500, label: 'Media' },
              { w: 700, label: 'Negrita' },
              { w: 900, label: 'Extra' },
            ] as const
          ).map((item) => (
            <button
              key={item.w}
              type="button"
              onClick={() => onChange((prev) => ({ ...prev, fontWeight: item.w }))}
              className={`px-2.5 py-1 rounded-md text-[11px] border transition-colors cursor-pointer ${
                style.fontWeight === item.w
                  ? 'bg-sky-500/15 border-sky-400 text-sky-200'
                  : 'bg-[#0B0D11] border-white/10 text-slate-400 hover:text-slate-200'
              }`}
            >
              {item.label}
            </button>
          ))}

          <button
            type="button"
            onClick={() => onChange((prev) => ({ ...prev, italic: !prev.italic }))}
            className={`px-2.5 py-1 rounded-md text-[11px] italic border transition-colors cursor-pointer ${
              style.italic
                ? 'bg-sky-500/15 border-sky-400 text-sky-200'
                : 'bg-[#0B0D11] border-white/10 text-slate-400 hover:text-slate-200'
            }`}
          >
            Cursiva
          </button>

          <button
            type="button"
            onClick={() => onChange((prev) => ({ ...prev, uppercase: !prev.uppercase }))}
            className={`px-2.5 py-1 rounded-md text-[11px] border transition-colors cursor-pointer ${
              style.uppercase
                ? 'bg-sky-500/15 border-sky-400 text-sky-200'
                : 'bg-[#0B0D11] border-white/10 text-slate-400 hover:text-slate-200'
            }`}
          >
            AA
          </button>
        </div>

        {/* Text color */}
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs text-slate-400">Color de texto</span>
          <div className="flex items-center gap-1.5">
            {SWATCHES.slice(0, 5).map((c) => (
              <button
                key={c}
                type="button"
                aria-label={`Color ${c}`}
                onClick={() =>
                  onChange((prev) => ({ ...prev, textColor: c, gradientEnabled: false }))
                }
                className={`w-5 h-5 rounded-full border cursor-pointer ${
                  !style.gradientEnabled && style.textColor === c
                    ? 'ring-2 ring-sky-400 ring-offset-1 ring-offset-[#12151B]'
                    : 'border-white/20'
                }`}
                style={{ backgroundColor: c }}
              />
            ))}
            <input
              type="color"
              value={style.textColor}
              onChange={(e) =>
                onChange((prev) => ({
                  ...prev,
                  textColor: e.target.value,
                  gradientEnabled: false,
                }))
              }
              className="w-6 h-6 rounded bg-transparent border border-white/20 cursor-pointer"
              title="Selector de color personalizado"
            />
          </div>
        </div>
      </section>

      <div className="h-px bg-white/[0.07]" />

      {/* Text Effects */}
      <section className="space-y-3.5">
        <h4 className="text-xs font-semibold text-slate-200">Efectos de texto y animación</h4>

        {/* Animation */}
        <div className="space-y-1.5">
          <span className="text-xs text-slate-400 block">Animación de entrada / palabra</span>
          <div className="grid grid-cols-3 gap-1.5">
            {(
              [
                { id: 'none', label: 'Fija' },
                { id: 'fade', label: 'Fade' },
                { id: 'pop', label: 'Pop' },
                { id: 'slide-up', label: 'Deslizar' },
                { id: 'typewriter', label: 'Máquina' },
                { id: 'karaoke', label: 'Karaoke' },
              ] as Array<{ id: SubtitleAnimation; label: string }>
            ).map((anim) => (
              <button
                key={anim.id}
                type="button"
                onClick={() => onChange((prev) => ({ ...prev, animation: anim.id }))}
                className={`py-1.5 px-1 rounded-md text-[11px] font-medium border transition-colors cursor-pointer whitespace-nowrap ${
                  style.animation === anim.id
                    ? 'bg-sky-500/15 border-sky-400 text-sky-200'
                    : 'bg-[#0B0D11] border-white/10 text-slate-400 hover:text-slate-200'
                }`}
              >
                {anim.label}
              </button>
            ))}
          </div>
        </div>

        {/* Highlight / Background Box */}
        <div className="space-y-2">
          <span className="text-xs text-slate-400 block">Resaltado / Fondo</span>
          <div className="grid grid-cols-4 gap-1.5">
            {(
              [
                { id: 'none', label: 'Ninguno' },
                { id: 'box', label: 'Caja' },
                { id: 'pill', label: 'Cápsula' },
                { id: 'word', label: 'Palabra' },
              ] as Array<{ id: SubtitleHighlightMode; label: string }>
            ).map((h) => (
              <button
                key={h.id}
                type="button"
                onClick={() => onChange((prev) => ({ ...prev, highlightMode: h.id }))}
                className={`py-1.5 rounded-md text-[11px] font-medium border transition-colors cursor-pointer ${
                  style.highlightMode === h.id
                    ? 'bg-sky-500/15 border-sky-400 text-sky-200'
                    : 'bg-[#0B0D11] border-white/10 text-slate-400 hover:text-slate-200'
                }`}
              >
                {h.label}
              </button>
            ))}
          </div>

          {style.highlightMode !== 'none' && (
            <div className="flex items-center gap-3 pt-1">
              <input
                type="color"
                value={style.highlightColor}
                onChange={(e) =>
                  onChange((prev) => ({ ...prev, highlightColor: e.target.value }))
                }
                className="w-7 h-7 rounded bg-transparent border border-white/20 cursor-pointer shrink-0"
                title="Color de resaltado"
              />
              <div className="flex-1">
                <RangeRow
                  label="Opacidad fondo"
                  valueText={`${style.highlightOpacity}%`}
                  min={15}
                  max={100}
                  value={style.highlightOpacity}
                  onChange={(v) => onChange((prev) => ({ ...prev, highlightOpacity: v }))}
                />
              </div>
            </div>
          )}
        </div>

        {/* Gradient */}
        <EffectToggleBlock
          label="Degradado en texto"
          enabled={style.gradientEnabled}
          onToggle={(v) => onChange((prev) => ({ ...prev, gradientEnabled: v }))}
        >
          <div className="flex items-center gap-2">
            <label className="flex items-center gap-1.5 text-[11px] text-slate-400">
              <span>Inicio</span>
              <input
                type="color"
                value={style.gradientFrom}
                onChange={(e) =>
                  onChange((prev) => ({ ...prev, gradientFrom: e.target.value }))
                }
                className="w-6 h-6 rounded bg-transparent border border-white/20 cursor-pointer"
              />
            </label>
            <label className="flex items-center gap-1.5 text-[11px] text-slate-400">
              <span>Fin</span>
              <input
                type="color"
                value={style.gradientTo}
                onChange={(e) =>
                  onChange((prev) => ({ ...prev, gradientTo: e.target.value }))
                }
                className="w-6 h-6 rounded bg-transparent border border-white/20 cursor-pointer"
              />
            </label>
            <div className="flex-1">
              <RangeRow
                label="Ángulo"
                valueText={`${style.gradientAngle}°`}
                min={0}
                max={360}
                value={style.gradientAngle}
                onChange={(v) => onChange((prev) => ({ ...prev, gradientAngle: v }))}
              />
            </div>
          </div>
        </EffectToggleBlock>

        {/* Outline */}
        <EffectToggleBlock
          label="Contorno (Outline)"
          enabled={style.outlineEnabled}
          onToggle={(v) => onChange((prev) => ({ ...prev, outlineEnabled: v }))}
        >
          <div className="flex items-center gap-3">
            <input
              type="color"
              value={style.outlineColor}
              onChange={(e) =>
                onChange((prev) => ({ ...prev, outlineColor: e.target.value }))
              }
              className="w-6 h-6 rounded bg-transparent border border-white/20 cursor-pointer shrink-0"
            />
            <div className="flex-1">
              <RangeRow
                label="Grosor"
                valueText={`${style.outlineWidth} px`}
                min={1}
                max={14}
                value={style.outlineWidth}
                onChange={(v) => onChange((prev) => ({ ...prev, outlineWidth: v }))}
              />
            </div>
          </div>
        </EffectToggleBlock>

        {/* Shadow */}
        <EffectToggleBlock
          label="Sombra paralela"
          enabled={style.shadowEnabled}
          onToggle={(v) => onChange((prev) => ({ ...prev, shadowEnabled: v }))}
        >
          <div className="flex items-center gap-3">
            <input
              type="color"
              value={style.shadowColor}
              onChange={(e) =>
                onChange((prev) => ({ ...prev, shadowColor: e.target.value }))
              }
              className="w-6 h-6 rounded bg-transparent border border-white/20 cursor-pointer shrink-0"
            />
            <div className="flex-1 grid grid-cols-2 gap-2">
              <RangeRow
                label="Desenfoque"
                valueText={`${style.shadowBlur}px`}
                min={0}
                max={32}
                value={style.shadowBlur}
                onChange={(v) => onChange((prev) => ({ ...prev, shadowBlur: v }))}
              />
              <RangeRow
                label="Desplaz. Y"
                valueText={`${style.shadowOffsetY}px`}
                min={0}
                max={20}
                value={style.shadowOffsetY}
                onChange={(v) => onChange((prev) => ({ ...prev, shadowOffsetY: v }))}
              />
            </div>
          </div>
        </EffectToggleBlock>

        {/* 3D Extrusion */}
        <EffectToggleBlock
          label="Efecto 3D (extrusión)"
          enabled={style.effect3dEnabled}
          onToggle={(v) => onChange((prev) => ({ ...prev, effect3dEnabled: v }))}
        >
          <div className="flex items-center gap-3">
            <input
              type="color"
              value={style.effect3dColor}
              onChange={(e) =>
                onChange((prev) => ({ ...prev, effect3dColor: e.target.value }))
              }
              className="w-6 h-6 rounded bg-transparent border border-white/20 cursor-pointer shrink-0"
            />
            <div className="flex-1">
              <RangeRow
                label="Profundidad 3D"
                valueText={`${style.effect3dDepth} px`}
                min={1}
                max={14}
                value={style.effect3dDepth}
                onChange={(v) => onChange((prev) => ({ ...prev, effect3dDepth: v }))}
              />
            </div>
          </div>
        </EffectToggleBlock>
      </section>
    </div>
  );
};

const RangeRow: React.FC<{
  label: string;
  valueText: string;
  min: number;
  max: number;
  value: number;
  onChange: (val: number) => void;
}> = ({ label, valueText, min, max, value, onChange }) => (
  <div className="space-y-1">
    <div className="flex items-center justify-between text-[11px]">
      <span className="text-slate-400">{label}</span>
      <span className="font-mono-tabular text-slate-200">{valueText}</span>
    </div>
    <input
      type="range"
      min={min}
      max={max}
      value={value}
      onChange={(e) => onChange(Number(e.target.value))}
      className="w-full studio-slider"
    />
  </div>
);

const EffectToggleBlock: React.FC<{
  label: string;
  enabled: boolean;
  onToggle: (val: boolean) => void;
  children: React.ReactNode;
}> = ({ label, enabled, onToggle, children }) => (
  <div className="space-y-2 p-2.5 rounded-lg bg-[#0B0D11]/80 border border-white/[0.06]">
    <div className="flex items-center justify-between">
      <span className="text-xs text-slate-200">{label}</span>
      <button
        type="button"
        role="switch"
        aria-checked={enabled}
        onClick={() => onToggle(!enabled)}
        className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
          enabled ? 'bg-sky-500' : 'bg-white/15'
        }`}
      >
        <span
          className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${
            enabled ? 'translate-x-4.5' : 'translate-x-1'
          }`}
        />
      </button>
    </div>
    {enabled && <div className="pt-1">{children}</div>}
  </div>
);
