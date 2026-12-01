(function () {
  const SCALE_X = 79.86;
  const SCALE_Y = 100;
  const project = ([lon, lat]) => [(lon + 124.5) * SCALE_X, (42.2 - lat) * SCALE_Y];

  const CALIFORNIA = [
    [-124.21, 42.0], [-120.0, 42.0], [-120.0, 39.0], [-114.63, 35.0], [-114.57, 34.8],
    [-114.13, 34.27], [-114.43, 34.08], [-114.53, 33.93], [-114.5, 33.69], [-114.72, 33.41],
    [-114.7, 33.09], [-114.47, 32.84], [-114.72, 32.72], [-117.12, 32.53], [-117.25, 32.73],
    [-117.28, 33.05], [-117.4, 33.24], [-117.6, 33.39], [-117.93, 33.62], [-118.17, 33.75],
    [-118.41, 33.74], [-118.4, 33.9], [-118.52, 34.03], [-118.8, 34.02], [-119.22, 34.15],
    [-119.6, 34.42], [-120.01, 34.46], [-120.47, 34.45], [-120.62, 34.57], [-120.64, 34.97],
    [-120.86, 35.21], [-121.29, 35.67], [-121.87, 36.3], [-121.93, 36.56], [-121.79, 36.8],
    [-121.98, 36.96], [-122.39, 37.18], [-122.51, 37.53], [-122.51, 37.78], [-123.02, 38.0],
    [-123.7, 38.92], [-123.83, 39.36], [-123.85, 39.83], [-124.36, 40.26], [-124.21, 40.75],
    [-124.1, 41.03], [-124.16, 41.74],
  ];

  const POINTS = {
    haight: { ll: [-122.447, 37.770], name: "Haight-Ashbury",  type: "family",    step: "joining",   dx: 10,  dy: 5 },
    spahn:  { ll: [-118.631, 34.273], name: "Spahn Ranch",     type: "family",    step: "community", dx: -10, dy: -6, alignEnd: true },
    canoga: { ll: [-118.594, 34.231], name: "Canoga Park",     type: "family",    step: "teachings", dx: 10,  dy: 10 },
    barker: { ll: [-117.089, 35.904], name: "Barker Ranch",    type: "family",    step: "control",   dx: 10,  dy: 5 },
    hall:   { ll: [-118.242, 34.055], name: "Hall of Justice", type: "aftermath", step: "aftermath", dx: 10,  dy: 14 },
  };

  const ROUTE = ["haight", "spahn", "canoga", "barker"];

  const STEP_ORDER = ["intro", "joining", "community", "teachings", "control", "aftermath", "findings"];

  const VIEW_FULL = { center: [-119.29, 37.3], w: 860, h: 1010 };
  const VIEW_LA = { center: [-118.436, 34.164], w: 62, h: 46 };
  const VIEWS = {
    intro: VIEW_FULL,
    joining: { center: [-122.2, 37.75], w: 160, h: 160 },
    community: VIEW_LA,
    teachings: VIEW_LA,
    control: { center: [-117.86, 35.09], w: 220, h: 290 },
    aftermath: VIEW_LA,
    findings: VIEW_FULL,
  };

  const REGIONS = [
    { ll: [-122.3, 38.35], name: "San Francisco" },
    { ll: [-117.15, 34.45], name: "Los Angeles" },
    { ll: [-116.95, 36.55], name: "Death Valley" },
  ];

  const DESKTOP_MIN_WIDTH = 820;
  const ZOOM_DURATION_MS = 1100;
  const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const SVG_NS = "http://www.w3.org/2000/svg";
  const svg = document.getElementById("map");

  function createSvgElement(tag, attrs = {}) {
    const node = document.createElementNS(SVG_NS, tag);
    for (const name in attrs) node.setAttribute(name, attrs[name]);
    return node;
  }

  const toPathData = (coords) => "M" + coords.map((c) => c.join(",")).join("L");

  svg.appendChild(createSvgElement("path", {
    class: "land",
    d: toPathData(CALIFORNIA.map(project)) + "Z",
  }));

  const regionLabels = REGIONS.map((region) => {
    const [x, y] = project(region.ll);
    const label = createSvgElement("text", { class: "region", "text-anchor": "middle", x, y });
    label.textContent = region.name;
    svg.appendChild(label);
    return label;
  });

  const routeLine = createSvgElement("path", { class: "route", "stroke-dasharray": "7 6" });
  svg.appendChild(routeLine);

  const markers = {};
  for (const id in POINTS) {
    const point = POINTS[id];
    const [x, y] = project(point.ll);

    const dot = createSvgElement("circle", { class: "pt " + point.type, cx: x, cy: y });
    const tooltip = createSvgElement("title");
    tooltip.textContent = point.name;
    dot.appendChild(tooltip);
    dot.addEventListener("click", () => {
      document.getElementById(point.step).scrollIntoView({
        behavior: prefersReducedMotion ? "auto" : "smooth",
        block: "start",
      });
    });

    const label = createSvgElement("text", {
      class: "lbl " + point.type,
      "text-anchor": point.alignEnd ? "end" : "start",
    });
    label.textContent = point.name;

    svg.appendChild(dot);
    svg.appendChild(label);
    markers[id] = { point, x, y, dot, label };
  }

  let currentStep = null;
  let viewBox = null;
  let animationFrame = 0;

  const stepIndex = (step) => STEP_ORDER.indexOf(step);
  const hasReached = (step) => stepIndex(currentStep) >= stepIndex(step);

  function viewBoxFor(step) {
    const view = VIEWS[step];
    const screenW = window.innerWidth;
    const screenH = window.innerHeight;
    const aspect = screenW / screenH;
    const isDesktop = screenW > DESKTOP_MIN_WIDTH;

    const visibleW = isDesktop ? screenW * 0.55 : screenW;
    const visibleH = isDesktop ? screenH : screenH * 0.45;

    const w = Math.max(view.w * (screenW / visibleW), view.h * (screenH / visibleH) * aspect);
    const h = w / aspect;
    const [cx, cy] = project(view.center);

    let shiftX = 0;
    let shiftY = 0;
    if (isDesktop) {
      const isOverview = step === "intro" || step === "findings";
      shiftX = w * (isOverview ? 0.27 : 0.2);
    } else {
      shiftY = h * 0.25;
    }

    return { x: cx - w / 2 - shiftX, y: cy - h / 2 + shiftY, w, h };
  }

  function draw() {
    if (!viewBox) return;
    svg.setAttribute("viewBox", `${viewBox.x} ${viewBox.y} ${viewBox.w} ${viewBox.h}`);

    const px = viewBox.w / window.innerWidth;
    const isZoomedIn = viewBox.w < 600;

    regionLabels.forEach((label) => {
      label.classList.toggle("hidden", isZoomedIn);
      label.setAttribute("font-size", 13 * px);
    });

    for (const id in markers) {
      const { point, x, y, dot, label } = markers[id];
      const isShown = hasReached(point.step);
      const isActive = point.step === currentStep;

      dot.classList.toggle("hidden", !isShown);
      dot.classList.toggle("active", isActive);
      dot.setAttribute("r", (isActive ? 8 : 5) * px);

      label.classList.toggle("hidden", !(isShown && isActive));
      label.setAttribute("x", x + point.dx * px);
      label.setAttribute("y", y + point.dy * px);
      label.setAttribute("font-size", 15 * px);
    }

    const routePoints = ROUTE
      .filter((id) => hasReached(POINTS[id].step))
      .map((id) => [markers[id].x, markers[id].y]);
    routeLine.setAttribute("d", routePoints.length > 1 ? toPathData(routePoints) : "");
  }

  const easeInOutCubic = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  const lerp = (a, b, t) => a + (b - a) * t;

  function animateTo(target) {
    const start = { ...viewBox };
    const startTime = performance.now();
    cancelAnimationFrame(animationFrame);

    const tick = (now) => {
      const t = Math.min(1, (now - startTime) / ZOOM_DURATION_MS);
      const e = easeInOutCubic(t);
      viewBox = {
        x: lerp(start.x, target.x, e),
        y: lerp(start.y, target.y, e),
        w: lerp(start.w, target.w, e),
        h: lerp(start.h, target.h, e),
      };
      draw();
      if (t < 1) animationFrame = requestAnimationFrame(tick);
    };
    animationFrame = requestAnimationFrame(tick);
  }

  const steps = [...document.querySelectorAll(".step")];
  const navBar = document.querySelector(".nav-links");
  const navLinks = navBar.querySelectorAll("a");

  function goToStep(step) {
    if (step === currentStep && viewBox) return;
    currentStep = step;

    steps.forEach((s) => s.classList.toggle("is-active", s.dataset.step === step));
    navLinks.forEach((a) => a.classList.toggle("current", a.dataset.for === step));

    const currentLink = navBar.querySelector(`a[data-for="${step}"]`);
    if (currentLink) {
      navBar.scrollLeft = currentLink.offsetLeft - (navBar.clientWidth - currentLink.offsetWidth) / 2;
    }

    const target = viewBoxFor(step);
    if (!viewBox || prefersReducedMotion) {
      viewBox = target;
      draw();
    } else {
      animateTo(target);
    }
  }

  function detectStep() {
    const middle = window.innerHeight / 2;
    let picked = steps[0];
    for (const s of steps) {
      if (s.getBoundingClientRect().top <= middle) picked = s;
    }
    goToStep(picked.dataset.step);
  }

  const progressBar = document.getElementById("progress");

  function onScroll() {
    detectStep();
    const maxScroll = document.documentElement.scrollHeight - window.innerHeight;
    const percent = maxScroll > 0 ? (window.scrollY / maxScroll) * 100 : 0;
    progressBar.style.width = percent + "%";
  }

  function onResize() {
    viewBox = viewBoxFor(currentStep);
    draw();
  }

  window.addEventListener("scroll", onScroll, { passive: true });
  window.addEventListener("resize", onResize);

  goToStep("intro");
  onScroll();
  if (document.fonts) document.fonts.ready.then(draw);
})();