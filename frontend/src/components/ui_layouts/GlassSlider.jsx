import React, { useCallback, useRef, useState } from 'react';

/**
 * GlassSlider — frosted-glass slider family.
 *
 * Exports:
 *  - GlassSlider      : pointer-driven range track, single or dual handles, optional ticks
 *  - GlassTickSlider  : single handle snapping to labelled stops (discrete options)
 *  - GlassBandSlider  : one track split into bands, multi-select
 *  - GlassMultiSlider : multi-select option chips + a range handle(s)
 *
 * All four share the same monochrome frosted skin (class prefix `gslider`).
 */

const clamp = (v, min, max) => Math.min(max, Math.max(min, v));

const toRatio = (v, min, max) => (max === min ? 0 : (v - min) / (max - min));

const snap = (v, step) => {
  if (!step) return v;
  const decimals = (String(step).split('.')[1] || '').length;
  return parseFloat((Math.round(v / step) * step).toFixed(decimals));
};

const normalizeTicks = (ticks) =>
  (ticks || []).map((t) =>
    typeof t === 'number' ? { value: t, label: t } : { value: t.value, label: t.label ?? t.value },
  );

function GlassSlider({
  min = 0,
  max = 100,
  step = 1,
  value,
  values,
  onChange,
  format = (v) => v,
  ticks,
  showEndpoints = false,
  disabled = false,
  ariaLabel = 'Slider',
  className = '',
  style = {},
}) {
  const isRange = Array.isArray(values);
  const trackRef = useRef(null);
  const [dragging, setDragging] = useState(null);

  const current = isRange ? values : [value ?? min];
  const pct = (v) => `${clamp(toRatio(v, min, max), 0, 1) * 100}%`;

  const valueFromClientX = useCallback(
    (clientX) => {
      const rect = trackRef.current?.getBoundingClientRect();
      if (!rect || rect.width === 0) return min;
      const ratio = clamp((clientX - rect.left) / rect.width, 0, 1);
      return snap(min + ratio * (max - min), step);
    },
    [min, max, step],
  );

  const commit = useCallback(
    (index, next) => {
      if (!onChange) return;
      if (!isRange) {
        onChange(clamp(next, min, max));
        return;
      }
      const out = [...values];
      out[index] = next;
      if (index === 0 && out[0] > out[1]) out[0] = out[1];
      if (index === 1 && out[1] < out[0]) out[1] = out[0];
      onChange(out);
    },
    [onChange, isRange, values, min, max],
  );

  const handlePointerDown = (index) => (e) => {
    if (disabled) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    setDragging(index);
    commit(index, valueFromClientX(e.clientX));
  };

  const handlePointerMove = (index) => (e) => {
    if (disabled || dragging !== index) return;
    commit(index, valueFromClientX(e.clientX));
  };

  const handlePointerUp = (e) => {
    if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    setDragging(null);
  };

  const handleKeyDown = (index) => (e) => {
    if (disabled) return;
    const increment = e.shiftKey ? (step || 1) * 10 : step || 1;
    let next = current[index];
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') next += increment;
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') next -= increment;
    else if (e.key === 'Home') next = min;
    else if (e.key === 'End') next = max;
    else return;
    e.preventDefault();
    commit(index, snap(clamp(next, min, max), step));
  };

  const trackPoints = normalizeTicks(ticks);

  return (
    <div className={`gslider ${isRange ? 'is-range' : ''} ${disabled ? 'is-disabled' : ''} ${className}`} style={style}>
      <div
        ref={trackRef}
        className="gslider-track"
        onPointerDown={(e) => {
          if (disabled || e.target.closest('.gslider-handle')) return;
          const v = valueFromClientX(e.clientX);
          const index = isRange ? (Math.abs(v - current[0]) <= Math.abs(v - current[1]) ? 0 : 1) : 0;
          setDragging(index);
          commit(index, v);
        }}
        onPointerMove={(e) => dragging !== null && commit(dragging, valueFromClientX(e.clientX))}
        onPointerUp={() => setDragging(null)}
      >
        <div
          className="gslider-fill"
          style={
            isRange
              ? { left: pct(current[0]), width: `${toRatio(current[1], min, max) * 100 - toRatio(current[0], min, max) * 100}%` }
              : { left: 0, width: pct(current[0]) }
          }
        />

        {trackPoints.map((t) => (
          <span key={t.value} className="gslider-mark" style={{ left: pct(t.value) }} />
        ))}

        {current.map((v, index) => (
          <button
            key={index}
            type="button"
            role="slider"
            className={`gslider-handle ${dragging === index ? 'is-dragging' : ''}`}
            style={{ left: pct(v) }}
            aria-label={ariaLabel}
            aria-valuemin={min}
            aria-valuemax={max}
            aria-valuenow={v}
            aria-valuetext={String(format(v))}
            aria-disabled={disabled}
            disabled={disabled}
            onPointerDown={handlePointerDown(index)}
            onPointerMove={handlePointerMove(index)}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            onKeyDown={handleKeyDown(index)}
          >
            <span className="gslider-handle-grip" />
          </button>
        ))}
      </div>

      {trackPoints.length > 0 && (
        <div className="gslider-ticks">
          {trackPoints.map((t) => (
            <span key={t.value} className="gslider-tick" style={{ left: pct(t.value) }}>
              {t.label}
            </span>
          ))}
        </div>
      )}

      {showEndpoints && !trackPoints.length && (
        <div className="gslider-endpoints">
          <span>{format(min)}</span>
          <span>{format(max)}</span>
        </div>
      )}
    </div>
  );
}

function GlassTickSlider({ options = [], value, onChange, disabled = false, ariaLabel = 'Options', className = '', style = {} }) {
  const count = Math.max(1, options.length);
  const rawIdx = options.findIndex((o) => o.value === value);
  const index = rawIdx >= 0 ? rawIdx : 0;

  return (
    <div className={`gslider gslider-tick-slider ${disabled ? 'is-disabled' : ''} ${className}`} style={style}>
      <div className="gslider-tick-row" role="radiogroup" aria-label={ariaLabel}>
        <span
          className="gslider-tick-thumb"
          aria-hidden="true"
          style={{
            width: `calc((100% - 6px) / ${count})`,
            left: `calc(3px + ${index} * ((100% - 6px) / ${count}))`,
          }}
        />
        {options.map((opt) => {
          const Icon = opt.icon;
          const isActive = opt.value === value;
          return (
            <button
              key={opt.value}
              type="button"
              role="radio"
              aria-checked={isActive}
              aria-label={opt.label || String(opt.value)}
              disabled={disabled}
              className={`gslider-tick-opt ${isActive ? 'is-active' : ''}`}
              onClick={() => onChange && onChange(opt.value)}
            >
              {Icon && <Icon size={13} strokeWidth={isActive ? 2.3 : 1.9} />}
              {opt.label && <span>{opt.label}</span>}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function GlassBandSlider({ bands = [], value = [], onChange, disabled = false, ariaLabel = 'Bands', className = '', style = {} }) {
  const domain = bands.length
    ? [Math.min(...bands.map((b) => b.from)), Math.max(...bands.map((b) => b.to))]
    : [0, 1];
  const [lo, hi] = domain;
  const span = hi - lo || 1;

  const toggle = (id) => {
    if (disabled || !onChange) return;
    onChange(value.includes(id) ? value.filter((v) => v !== id) : [...value, id]);
  };

  return (
    <div className={`gslider gslider-band-slider ${disabled ? 'is-disabled' : ''} ${className}`} style={style}>
      <div className="gslider-band-row" role="group" aria-label={ariaLabel}>
        {bands.map((band) => {
          const isActive = value.includes(band.id);
          const width = `${(clamp(band.to - band.from, 0, span) / span) * 100}%`;
          return (
            <button
              key={band.id}
              type="button"
              aria-pressed={isActive}
              disabled={disabled}
              className={`gslider-band ${isActive ? 'is-active' : ''}`}
              style={{ flexBasis: width, flexGrow: 0 }}
              onClick={() => toggle(band.id)}
              title={band.label}
            >
              <span className="gslider-band-label">{band.label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function GlassMultiSlider({
  options = [],
  selected = [],
  onToggleOption,
  label,
  min = 0,
  max = 100,
  step = 1,
  value,
  values,
  onChange,
  format,
  disabled = false,
  ariaLabel = 'Multi slider',
  className = '',
  style = {},
}) {
  return (
    <div className={`gslider gslider-multi ${disabled ? 'is-disabled' : ''} ${className}`} style={style}>
      {(label || options.length > 0) && (
        <div className="gslider-multi-head">
          {label && <span className="gslider-multi-label">{label}</span>}
          {options.length > 0 && (
            <div className="gslider-chip-row" role="group" aria-label={`${ariaLabel} options`}>
              {options.map((opt) => {
                const isActive = selected.includes(opt.value);
                const Icon = opt.icon;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    aria-pressed={isActive}
                    disabled={disabled}
                    className={`gslider-chip ${isActive ? 'is-active' : ''}`}
                    onClick={() => onToggleOption && onToggleOption(opt.value)}
                  >
                    {Icon && <Icon size={12} strokeWidth={2} />}
                    {opt.label && <span>{opt.label}</span>}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      <GlassSlider
        min={min}
        max={max}
        step={step}
        value={value}
        values={values}
        onChange={onChange}
        format={format}
        disabled={disabled}
        ariaLabel={ariaLabel}
      />
    </div>
  );
}

export { GlassSlider, GlassTickSlider, GlassBandSlider, GlassMultiSlider };
export default GlassSlider;
