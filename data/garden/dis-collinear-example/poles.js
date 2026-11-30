(() => {
  const root = document.getElementById("collinear-poles");
  const input = root.querySelector("input");
  const frames = [...root.querySelectorAll("[data-gap]")];
  const value = root.querySelector("#pole-value");
  const gap = root.querySelector("#pole-gap");
  function draw() {
    const index = input.valueAsNumber;
    frames.forEach((frame, i) => { frame.hidden = i !== index; });
    value.textContent = Number(frames[index].dataset.ratio).toFixed(2);
    input.setAttribute("aria-valuetext", value.textContent);
    gap.textContent = index === 0 ? "Pinch at k⁰ = P⁰/2 · zero real-axis separation"
      : "Real-axis separation · " + frames[index].dataset.gap + " P⁰";
  }
  input.addEventListener("input", draw);
  draw();
})();
