import React from "react";

const marks = {
  sunrise: (
    <>
      <path d="M3 18.8h22M7.5 23h13" />
      <path className="tint" d="M6.5 18.7a7.5 7.5 0 0 1 15 0Z" />
      <path d="M14 3v3M4.2 7.6l2.1 2.1M23.8 7.6l-2.1 2.1M2 13.8l1.5.5M26 13.8l-1.5.5" />
    </>
  ),
  sheets: (
    <>
      <path d="M5.7 21.5 2.6 9.1q-.6-2.5 1.9-3.2l10-2.6q2.4-.6 3 1.9l.4 1.3" />
      <rect
        className="tint"
        x="9.2"
        y="8.2"
        width="15"
        height="16.6"
        rx="3.5"
        transform="rotate(9 16.7 16.5)"
      />
      <path d="M14.2 13.1l6 1M13.6 17l3.4.6" />
    </>
  ),
  paths: (
    <>
      <path d="M6 21.8V10a4.8 4.8 0 0 1 9.6 0v8.4a3.9 3.9 0 0 0 7.8 0v-4.2" />
      <circle cx="6" cy="21" r="3" className="tint" />
      <path
        className="tint"
        d="M22 2.8c.9 3.1 1.6 4 4.4 5-2.8.8-3.7 1.8-4.4 4.6-.7-2.8-1.6-3.8-4.4-4.6 2.8-1 3.6-1.9 4.4-5Z"
      />
    </>
  ),
  progress: (
    <>
      <path d="M14 3.2A10.8 10.8 0 1 0 24.8 14M14 8.6A5.4 5.4 0 1 0 19.4 14" />
      <path d="M14 14 20 8" />
      <path className="tint" d="m19.1 8.9.2-4L23.4 1v3.6H27l-4 4.1Z" />
    </>
  ),
  settings: (
    <>
      <path d="M3 8h22M3 20h22" />
      <circle className="tint" cx="10" cy="8" r="4" />
      <circle className="tint" cx="19" cy="20" r="4" />
    </>
  ),
};
export function Mark({ name }) {
  return (
    <svg
      className={"mark mark-" + name}
      aria-hidden="true"
      viewBox="0 0 28 28"
      strokeWidth="2.2"
      stroke="currentColor"
      strokeLinejoin="round"
      strokeLinecap="round"
      fill="none"
    >
      {marks[name]}
    </svg>
  );
}
const lessons = ["hola", "rumbo", "ritmo", "hora", "tiempo"];
const subjects = {
  Programación: "codigo",
  Inglés: "hola",
  "Otros idiomas": "hola",
  "Matemáticas e ingeniería": "calculo",
  "Ciencias de la salud": "salud",
  Derecho: "ley",
  "Negocios y contabilidad": "negocios",
  "Diseño y comunicación": "creativo",
  Humanidades: "lectura",
  General: "ideas",
};
export function deckIcon(deck) {
  return "relieves/" + (lessons[deck.seed] ?? subjects[deck.area] ?? "ideas");
}
