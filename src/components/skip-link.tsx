"use client";

/** "Saltar al contenido": moves keyboard focus to the main landmark (not just the scroll position). */
export function SkipLink() {
  return (
    <a
      href="#contenido"
      className="skip-link"
      onClick={(e) => {
        const main = document.getElementById("contenido");
        if (!main) return;
        e.preventDefault();
        main.focus();
        main.scrollIntoView();
      }}
    >
      Saltar al contenido
    </a>
  );
}
