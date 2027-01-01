// La foto del producto "vuela" hasta el carrito al agregarlo.
export function volarAlCarrito(boton) {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const img = boton.closest(".pcard, .nov, .product")?.querySelector("img");
  const meta = document.querySelector(".cartbtn");
  if (!img || !meta || !img.animate) return;
  const a = img.getBoundingClientRect();
  const b = meta.getBoundingClientRect();
  const lado = Math.min(a.width, a.height, 220);
  const copia = img.cloneNode();
  copia.removeAttribute("srcset");
  copia.src = img.currentSrc || img.src;
  copia.className = "vuelo";
  Object.assign(copia.style, { left: `${a.left + (a.width - lado) / 2}px`, top: `${a.top + (a.height - lado) / 2}px`, width: `${lado}px`, height: `${lado}px` });
  document.body.appendChild(copia);
  const dx = b.left + b.width / 2 - (a.left + a.width / 2);
  const dy = b.top + b.height / 2 - (a.top + a.height / 2);
  copia.animate(
    [
      { transform: "translate(0,0) scale(1)", opacity: 1 },
      { transform: `translate(${dx * 0.45}px, ${dy * 0.7 - 60}px) scale(0.55) rotate(-8deg)`, opacity: 1, offset: 0.55 },
      { transform: `translate(${dx}px, ${dy}px) scale(0.08)`, opacity: 0.3 },
    ],
    { duration: 650, easing: "cubic-bezier(0.77, 0, 0.175, 1)" },
  ).finished.finally(() => copia.remove());
}
