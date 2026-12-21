import React, { useEffect, useRef } from "react";
import { ChevronDown, X } from "lucide-react";
export function Pet() {
  return (
    <picture className="pet">
      <source media="(prefers-reduced-motion: reduce)" srcSet="./bri.png" />
      <img
        alt="Bri, un capibara con una mandarina en la cabeza"
        src="./bri.webp"
      />
    </picture>
  );
}
export function Dropdown({ children, ...props }) {
  return (
    <span className="dropdown">
      <select {...props}>{children}</select>
      <ChevronDown aria-hidden="true" />
    </span>
  );
}
export function Select({ label, values, value, change }) {
  return (
    <label>
      {label}
      <Dropdown value={value} onChange={(e) => change(e.target.value)}>
        {values.map((x) => (
          <option key={x}>{x}</option>
        ))}
      </Dropdown>
    </label>
  );
}
export function Modal({ children, close }) {
  const ref = useRef();
  useEffect(() => {
    const el = ref.current;
    el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog
      ref={ref}
      onCancel={(e) => {
        e.stopPropagation();
        e.preventDefault();
        close?.();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) close?.();
      }}
    >
      <div className="modal">
        {close && (
          <button aria-label="Cerrar" className="circle close" onClick={close}>
            <X />
          </button>
        )}
        {children}
      </div>
    </dialog>
  );
}
