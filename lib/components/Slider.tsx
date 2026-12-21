"use client";

import {
  type InputHTMLAttributes,
  type MouseEvent,
  useRef,
} from "react";

export interface SliderProps
  extends Omit<
    InputHTMLAttributes<HTMLInputElement>,
    "type" | "value" | "defaultValue" | "onChange" | "min" | "max" | "step"
  > {
  value: number;
  /** Value to restore on double-click; defaults to the slider's initial mounted value. */
  defaultValue?: number;
  min: number;
  max: number;
  step?: number;
  onValueChange: (value: number) => void;
}

export default function Slider({
  value,
  defaultValue,
  min,
  max,
  step,
  onValueChange,
  onDoubleClick,
  className = "w-full accent-secondary",
  title = "Double-click to reset",
  disabled,
  ...rest
}: SliderProps) {
  const initialValueRef = useRef(value);
  const resetValue = defaultValue ?? initialValueRef.current;

  const handleDoubleClick = (e: MouseEvent<HTMLInputElement>) => {
    onDoubleClick?.(e);
    if (e.defaultPrevented || disabled) return;
    onValueChange(resetValue);
  };

  return (
    <input
      {...rest}
      type="range"
      min={min}
      max={max}
      step={step}
      value={value}
      disabled={disabled}
      title={title}
      onChange={(e) => onValueChange(Number(e.target.value))}
      onDoubleClick={handleDoubleClick}
      className={className}
    />
  );
}
