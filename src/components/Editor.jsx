import React, { useRef, useState, useEffect } from "react";
import { createPortal } from "react-dom";
import { Maximize2, Minimize2 } from "lucide-react";
import { Modal } from "./Controls";

export function Editor({ title, ...props }) {
  const [large, expand] = useState(false);
  const small = useRef(null),
    big = useRef(null);
  const selection = useRef(null);
  function switchSize(next) {
    const from = (next ? small : big).current;
    selection.current = [
      from.selectionStart,
      from.selectionEnd,
      from.selectionDirection,
    ];
    expand(next);
  }
  // Apply the selection once the dialog is open, before the next input event.
  useEffect(() => {
    if (!selection.current) return;
    const field = (large ? big : small).current;
    field.focus({ preventScroll: true });
    field.setSelectionRange(...selection.current);
    selection.current = null;
  }, [large]);
  return (
    <span className="longText">
      <textarea aria-label={title} ref={small} {...props} />
      <button
        type="button"
        className="expandText"
        title={"Ampliar " + title.toLowerCase()}
        aria-label={"Ampliar " + title.toLowerCase()}
        onClick={() => switchSize(true)}
      >
        <Maximize2 />
      </button>
      {large &&
        createPortal(
          <Modal close={() => switchSize(false)}>
            <section className="editor stack">
              <h2>{title}</h2>
              <textarea
                ref={big}
                aria-label={title + " ampliado"}
                value={props.value}
                readOnly={props.disabled}
                onChange={props.onChange}
                placeholder={props.placeholder}
                maxLength={props.maxLength}
              />
              <div className="between">
                <small>
                  {props.value.length.toLocaleString("es")} caracteres
                </small>
                <button
                  type="button"
                  className="primary"
                  onClick={() => switchSize(false)}
                >
                  <Minimize2 />
                  Listo
                </button>
              </div>
            </section>
          </Modal>,
          document.querySelector(".app"),
        )}
    </span>
  );
}
