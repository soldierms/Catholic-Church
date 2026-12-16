document.addEventListener("DOMContentLoaded", function () {
  var toggle = document.querySelector(".nav-toggle");
  var nav = document.querySelector(".nav");

  if (toggle && nav) {
    toggle.addEventListener("click", function () {
      nav.classList.toggle("open");
      var expanded = nav.classList.contains("open");
      toggle.setAttribute("aria-expanded", expanded);
    });

    document.querySelectorAll(".nav-links a").forEach(function (link) {
      link.addEventListener("click", function () {
        nav.classList.remove("open");
      });
    });
  }

  // Mark the current page: its own top-level link, or - for a page that
  // only appears in a dropdown - that entry and the parent it sits under.
  var path = window.location.pathname.split("/").pop() || "index.html";
  document.querySelectorAll(".nav-link").forEach(function (link) {
    if (link.getAttribute("href") === path) link.classList.add("active");
  });
  document.querySelectorAll(".nav-dropdown a").forEach(function (link) {
    if (link.getAttribute("href") !== path) return;
    link.classList.add("active");
    var parent = link.closest(".nav-item").querySelector(".nav-link");
    if (parent) parent.classList.add("active");
  });

  // Dropdowns open on hover and keyboard focus through CSS alone. A touch
  // screen wide enough for the desktop nav has neither, so there the first
  // tap on a parent opens its menu and the second follows the link.
  var dropdownItems = document.querySelectorAll(".nav-item.has-dropdown");
  function closeDropdowns(except) {
    dropdownItems.forEach(function (item) {
      if (item !== except) item.classList.remove("open");
    });
  }
  dropdownItems.forEach(function (item) {
    item.querySelector(".nav-link").addEventListener("click", function (event) {
      var desktopNav = !toggle || window.getComputedStyle(toggle).display === "none";
      var touchOnly = window.matchMedia("(hover: none)").matches;
      if (!desktopNav || !touchOnly || item.classList.contains("open")) return;
      event.preventDefault();
      closeDropdowns(item);
      item.classList.add("open");
    });
  });
  document.addEventListener("click", function (event) {
    if (!event.target.closest(".nav-item.has-dropdown")) closeDropdowns();
  });
  document.addEventListener("keydown", function (event) {
    if (event.key !== "Escape") return;
    closeDropdowns();
    var focused = document.activeElement;
    if (focused && focused.closest && focused.closest(".nav-item.has-dropdown")) focused.blur();
  });

  // Give the glass bar a soft shadow once the page has scrolled under it
  var header = document.querySelector(".site-header");
  if (header) {
    var setScrolled = function () {
      header.classList.toggle("scrolled", window.scrollY > 8);
    };
    setScrolled();
    window.addEventListener("scroll", setScrolled, { passive: true });
  }

  // ---- MOTION 1: staggered scroll reveal ----
  // Items cascade in based on their position within their own group. The
  // hidden state is only applied once JS runs (.reveal-ready), so content
  // is never left invisible if scripting is unavailable.
  var revealEls = document.querySelectorAll(
    ".card, .timeline-item, .min-item, .staff-card, .mass-row, .contact-card, .reason-chip, .gallery-item"
  );
  if ("IntersectionObserver" in window && revealEls.length) {
    revealEls.forEach(function (el) {
      var siblings = Array.prototype.slice.call(el.parentElement.children);
      var index = siblings.indexOf(el);
      // Cap the cascade so long lists don't crawl in.
      el.style.setProperty("--reveal-delay", Math.min(index, 6) * 0.08 + "s");
      el.classList.add("reveal-ready");
    });

    var io = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting) {
            entry.target.classList.add("in");
            io.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.12 }
    );
    revealEls.forEach(function (el) {
      io.observe(el);
    });
  }

  // ---- MOTION 2: pointer-tracked specular sheen on glass surfaces ----
  var glassPanels = document.querySelectorAll(
    ".card, .mass-card, .min-item, .patron, .staff-card, .contact-card, .footer-grid"
  );
  glassPanels.forEach(function (panel) {
    var queued = false;
    var px = 0;
    var py = 0;
    panel.addEventListener("pointermove", function (event) {
      var rect = panel.getBoundingClientRect();
      px = ((event.clientX - rect.left) / rect.width) * 100;
      py = ((event.clientY - rect.top) / rect.height) * 100;
      if (queued) return;
      queued = true;
      // Coalesce into a frame so rapid moves can't thrash style writes.
      window.requestAnimationFrame(function () {
        panel.style.setProperty("--mx", px + "%");
        panel.style.setProperty("--my", py + "%");
        queued = false;
      });
    });
  });

  // Photo slots: if the image isn't there, hide the <img> so the decorative
  // motif underneath shows through instead of a broken-image icon. It is
  // hidden rather than removed because site-data.js may later point it at a
  // photo uploaded in the admin; a later successful load shows it again.
  document.querySelectorAll("img.photo-slot").forEach(function (img) {
    var frame = img.parentElement;

    function photoLoaded() {
      img.hidden = false;
      // Hide the decorative motif so it can't sit on top of the photograph.
      if (frame) frame.classList.add("has-photo");
      // A photo that can be opened larger (e.g. Our Story) becomes clickable.
      if (window.GCCWireGalleryTiles) window.GCCWireGalleryTiles();
    }
    function photoMissing() {
      img.hidden = true;
      if (frame) frame.classList.remove("has-photo");
    }

    img.addEventListener("load", photoLoaded);
    img.addEventListener("error", photoMissing);
    // Load or error may already have fired before this script ran.
    if (img.complete) {
      if (img.naturalWidth > 0) photoLoaded();
      else photoMissing();
    }
  });

  // ---- Gallery lightbox ----
  // Any photo tile opens larger with a click or Enter/Space. Inside the
  // viewer: previous/next (arrows, buttons, swipe), zoom (buttons, +/- keys,
  // wheel, double-click/tap, pinch) and drag to pan while zoomed. Wiring is
  // exposed as GCCWireGalleryTiles() so site-data.js can call it again after
  // it injects tiles fetched from the database.
  // Zoomable photos: gallery tiles and executive portraits. Each kind is its
  // own group, so previous/next stays within the gallery or within the
  // executives.
  // Single photos in a frame (Our Story, Who We Are) opt in with .zoom-frame
  // and name their own group with data-lightbox-group.
  // A frame with data-zoom-src (the Who We Are flag) opens that image while
  // it has no photo of its own, and its photo once one is added.
  var ZOOMABLE = ".gallery-item.has-photo, .exec-portrait.has-img, .zoom-frame.has-photo, .zoom-frame[data-zoom-src]";
  function zoomSource(tile) {
    var photo = tile.querySelector("img");
    var usable = photo && !photo.hidden && !(photo.complete && photo.naturalWidth === 0);
    if (tile.classList.contains("zoom-frame") && !tile.classList.contains("has-photo")) usable = false;
    if (usable) {
      return { src: photo.currentSrc || photo.src, alt: photo.alt || "", caption: tile.getAttribute("data-caption") };
    }
    var fallback = tile.getAttribute("data-zoom-src");
    if (fallback) {
      return { src: fallback, alt: tile.getAttribute("data-zoom-alt") || "", caption: tile.getAttribute("data-zoom-caption") };
    }
    return null;
  }
  if (document.querySelector(".gallery-grid, #clergy-list, #officers-list, .zoom-frame")) {
    var lightbox = document.createElement("div");
    lightbox.className = "lightbox";
    lightbox.setAttribute("role", "dialog");
    lightbox.setAttribute("aria-modal", "true");
    lightbox.setAttribute("aria-label", "Photo viewer");
    lightbox.innerHTML =
      '<div class="lightbox-top">' +
        '<span class="lightbox-counter" aria-live="polite"></span>' +
        '<button type="button" class="lightbox-btn lightbox-close" aria-label="Close">&times;</button>' +
      "</div>" +
      '<button type="button" class="lightbox-btn lightbox-nav lightbox-prev" aria-label="Previous photo">&#8249;</button>' +
      '<div class="lightbox-stage"><img alt=""></div>' +
      '<button type="button" class="lightbox-btn lightbox-nav lightbox-next" aria-label="Next photo">&#8250;</button>' +
      '<div class="lightbox-bottom">' +
        '<p class="lightbox-caption"></p>' +
        '<div class="lightbox-zoom" role="group" aria-label="Zoom">' +
          '<button type="button" class="lightbox-btn" data-zoom="out" aria-label="Zoom out">&minus;</button>' +
          '<button type="button" class="lightbox-btn lightbox-zoom-level" data-zoom="reset" aria-label="Reset zoom">100%</button>' +
          '<button type="button" class="lightbox-btn" data-zoom="in" aria-label="Zoom in">+</button>' +
        "</div>" +
      "</div>";
    document.body.appendChild(lightbox);

    var lightboxImg = lightbox.querySelector("img");
    var lightboxStage = lightbox.querySelector(".lightbox-stage");
    var lightboxCaption = lightbox.querySelector(".lightbox-caption");
    var lightboxCounter = lightbox.querySelector(".lightbox-counter");
    var lightboxClose = lightbox.querySelector(".lightbox-close");
    var lightboxPrev = lightbox.querySelector(".lightbox-prev");
    var lightboxNext = lightbox.querySelector(".lightbox-next");
    var zoomLevel = lightbox.querySelector(".lightbox-zoom-level");
    var lastFocused = null;
    var tiles = [];
    var current = 0;

    // ---- Zoom + pan state ----
    var MAX_SCALE = 4;
    var STEP = 0.5;
    var DOUBLE_TAP_SCALE = 2.4;
    var scale = 1;
    var panX = 0;
    var panY = 0;
    var isPanning = false;
    var panStartX = 0;
    var panStartY = 0;
    var pinchStartDist = 0;
    var pinchStartScale = 1;
    var lastTapTime = 0;
    var swipeStartX = null;
    var swipeStartY = 0;
    var dragMoved = false; // a pan that ends over the backdrop must not close

    // Keep a zoomed photo from being dragged off screen: it may move only as
    // far as its enlarged edges reach.
    function clampPan() {
      var maxX = (lightboxImg.offsetWidth * (scale - 1)) / 2;
      var maxY = (lightboxImg.offsetHeight * (scale - 1)) / 2;
      panX = Math.max(-maxX, Math.min(maxX, panX));
      panY = Math.max(-maxY, Math.min(maxY, panY));
    }
    function applyTransform() {
      clampPan();
      lightboxImg.style.transform = "translate(" + panX + "px, " + panY + "px) scale(" + scale + ")";
      lightboxImg.style.cursor = scale > 1 ? "grab" : "zoom-in";
      zoomLevel.textContent = Math.round(scale * 100) + "%";
      lightbox.querySelector('[data-zoom="out"]').disabled = scale <= 1;
      lightbox.querySelector('[data-zoom="in"]').disabled = scale >= MAX_SCALE;
      lightbox.classList.toggle("zoomed", scale > 1);
    }
    function setZoom(nextScale) {
      scale = Math.min(MAX_SCALE, Math.max(1, Math.round(nextScale * 100) / 100));
      if (scale === 1) {
        panX = 0;
        panY = 0;
      }
      applyTransform();
    }
    function resetZoom() {
      isPanning = false;
      setZoom(1);
    }
    function toggleZoom() {
      setZoom(scale > 1 ? 1 : DOUBLE_TAP_SCALE);
    }
    function touchDistance(t1, t2) {
      var dx = t1.clientX - t2.clientX;
      var dy = t1.clientY - t2.clientY;
      return Math.sqrt(dx * dx + dy * dy);
    }

    function show(index) {
      if (!tiles.length) return;
      current = (index + tiles.length) % tiles.length;
      var tile = tiles[current];
      var source = zoomSource(tile);
      var caption = source.caption;
      if (caption === null) {
        var span = tile.querySelector("span");
        caption = span ? span.textContent : "";
      }
      lightboxImg.src = source.src;
      lightboxImg.alt = source.alt;
      lightboxCaption.textContent = caption || "";
      lightboxCounter.textContent = tiles.length > 1 ? current + 1 + " / " + tiles.length : "";
      var multiple = tiles.length > 1;
      lightboxPrev.hidden = !multiple;
      lightboxNext.hidden = !multiple;
      resetZoom();
    }
    function step(delta) {
      if (tiles.length > 1) show(current + delta);
    }

    function openLightbox(tile) {
      // Collected at open time so photos added later by site-data.js count.
      var group = tile.getAttribute("data-lightbox-group");
      tiles = Array.prototype.slice.call(
        document.querySelectorAll('[data-lightbox-group="' + group + '"]')
      ).filter(function (t) {
        // Skip photos that failed to load (and have no fallback image).
        return t.matches(ZOOMABLE) && zoomSource(t) !== null;
      });
      var index = tiles.indexOf(tile);
      if (index < 0) return;
      lastFocused = document.activeElement;
      show(index);
      document.body.classList.add("lightbox-open");
      lightbox.classList.add("open");
      lightboxClose.focus();
    }
    function closeLightbox() {
      lightbox.classList.remove("open");
      document.body.classList.remove("lightbox-open");
      resetZoom();
      if (lastFocused && lastFocused.focus) lastFocused.focus();
    }

    lightboxPrev.addEventListener("click", function () { step(-1); });
    lightboxNext.addEventListener("click", function () { step(1); });
    lightbox.querySelectorAll("[data-zoom]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var action = btn.getAttribute("data-zoom");
        if (action === "in") setZoom(scale + STEP);
        else if (action === "out") setZoom(scale - STEP);
        else setZoom(1);
      });
    });

    // Desktop: wheel to zoom
    lightbox.addEventListener(
      "wheel",
      function (event) {
        if (!lightbox.classList.contains("open")) return;
        event.preventDefault();
        setZoom(scale + (event.deltaY < 0 ? 0.35 : -0.35));
      },
      { passive: false }
    );

    // Desktop: double-click to zoom, drag to pan
    lightboxImg.addEventListener("dblclick", function (event) {
      event.preventDefault();
      toggleZoom();
    });
    lightboxImg.addEventListener("mousedown", function (event) {
      if (scale <= 1) return;
      event.preventDefault();
      isPanning = true;
      dragMoved = false;
      panStartX = event.clientX - panX;
      panStartY = event.clientY - panY;
      lightboxImg.classList.add("panning");
      lightboxImg.style.cursor = "grabbing";
    });
    window.addEventListener("mousemove", function (event) {
      if (!isPanning) return;
      dragMoved = true;
      panX = event.clientX - panStartX;
      panY = event.clientY - panStartY;
      applyTransform();
    });
    window.addEventListener("mouseup", function () {
      if (!isPanning) return;
      isPanning = false;
      lightboxImg.classList.remove("panning");
      lightboxImg.style.cursor = scale > 1 ? "grab" : "zoom-in";
    });

    // Touch: pinch to zoom, double-tap to zoom, one-finger drag to pan while
    // zoomed, and a sideways swipe to change photo while not zoomed.
    lightboxStage.addEventListener(
      "touchstart",
      function (event) {
        if (event.touches.length === 2) {
          swipeStartX = null;
          lightboxImg.classList.add("panning");
          pinchStartDist = touchDistance(event.touches[0], event.touches[1]);
          pinchStartScale = scale;
        } else if (event.touches.length === 1) {
          var t = event.touches[0];
          if (scale > 1) {
            isPanning = true;
            lightboxImg.classList.add("panning");
            panStartX = t.clientX - panX;
            panStartY = t.clientY - panY;
            swipeStartX = null;
          } else {
            swipeStartX = t.clientX;
            swipeStartY = t.clientY;
          }
          var now = Date.now();
          if (now - lastTapTime < 300) {
            swipeStartX = null;
            toggleZoom();
          }
          lastTapTime = now;
        }
      },
      { passive: true }
    );
    lightboxStage.addEventListener(
      "touchmove",
      function (event) {
        if (event.touches.length === 2) {
          event.preventDefault();
          var dist = touchDistance(event.touches[0], event.touches[1]);
          if (pinchStartDist > 0) setZoom(pinchStartScale * (dist / pinchStartDist));
        } else if (event.touches.length === 1 && isPanning) {
          event.preventDefault();
          panX = event.touches[0].clientX - panStartX;
          panY = event.touches[0].clientY - panStartY;
          applyTransform();
        } else if (event.touches.length === 1 && swipeStartX !== null) {
          event.preventDefault();
        }
      },
      { passive: false }
    );
    lightboxStage.addEventListener("touchend", function (event) {
      if (swipeStartX !== null && event.changedTouches.length) {
        var t = event.changedTouches[0];
        var dx = t.clientX - swipeStartX;
        var dy = t.clientY - swipeStartY;
        if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) step(dx < 0 ? 1 : -1);
        swipeStartX = null;
      }
      if (event.touches.length === 0) {
        isPanning = false;
        lightboxImg.classList.remove("panning");
      }
    });

    window.GCCWireGalleryTiles = function () {
      document
        .querySelectorAll(".gallery-item.has-photo:not([data-lightbox-wired]), .exec-portrait.has-img:not([data-lightbox-wired]), .zoom-frame.has-photo:not([data-lightbox-wired]), .zoom-frame[data-zoom-src]:not([data-lightbox-wired])")
        .forEach(function (tile) {
          var isExec = tile.classList.contains("exec-portrait");
          // A frame that may show either a fallback image or a photo gets a
          // neutral label rather than the photo's caption.
          var label = tile.hasAttribute("data-zoom-src") ? null : tile.getAttribute("data-caption");
          tile.setAttribute("data-lightbox-wired", "true");
          var group = tile.getAttribute("data-lightbox-group") || (isExec ? "executives" : "gallery");
          tile.setAttribute("data-lightbox-group", group);
          tile.setAttribute("tabindex", "0");
          tile.setAttribute("role", "button");
          tile.setAttribute("aria-label", label ? "View larger photo of " + label : tile.hasAttribute("data-zoom-src") ? "View larger image" : "View larger photo");
          tile.addEventListener("click", function () {
            openLightbox(tile);
          });
          tile.addEventListener("keydown", function (event) {
            if (event.key === "Enter" || event.key === " ") {
              event.preventDefault();
              openLightbox(tile);
            }
          });
        });
    };
    window.GCCWireGalleryTiles();

    // Clicking the dark backdrop (not the photo or a control) closes.
    lightbox.addEventListener("mousedown", function () {
      if (!isPanning) dragMoved = false; // a fresh press that is not a pan
    });
    lightbox.addEventListener("click", function (event) {
      if (dragMoved) {
        dragMoved = false;
        return;
      }
      if (event.target === lightbox || event.target === lightboxStage) closeLightbox();
    });
    lightboxClose.addEventListener("click", closeLightbox);
    document.addEventListener("keydown", function (event) {
      if (!lightbox.classList.contains("open")) return;
      var key = event.key;
      if (key === "Escape") closeLightbox();
      else if (key === "ArrowLeft") step(-1);
      else if (key === "ArrowRight") step(1);
      else if (key === "+" || key === "=") setZoom(scale + STEP);
      else if (key === "-" || key === "_") setZoom(scale - STEP);
      else if (key === "0") setZoom(1);
      else return;
      event.preventDefault();
    });
  }

  // ---- Footer glass: staggered reveal + pointer-tracked sheen ----
  var footerGrid = document.querySelector(".footer-grid");
  if (footerGrid) {
    // Arm the reveal only now, so the footer is never hidden without JS.
    if ("IntersectionObserver" in window) {
      footerGrid.classList.add("motion-ready");
      var footerIO = new IntersectionObserver(
        function (entries) {
          entries.forEach(function (entry) {
            if (entry.isIntersecting) {
              entry.target.classList.add("in");
              footerIO.unobserve(entry.target);
            }
          });
        },
        { threshold: 0.15 }
      );
      footerIO.observe(footerGrid);
    }
    // The pointer sheen for .footer-grid is wired up with the other glass
    // panels in MOTION 2 above.
  }

  // ---- Social handles ----
  // Any handle still pointing at the "#" placeholder hasn't been supplied
  // yet, so remove it rather than publish a dead link. Setting a real URL
  // in the markup is all that's needed to make one appear.
  document.querySelectorAll("a.social-slot").forEach(function (link) {
    var href = link.getAttribute("href");
    if (!href || href === "#") link.remove();
  });

  // Footer year
  var yearEl = document.getElementById("year");
  if (yearEl) yearEl.textContent = new Date().getFullYear();
});
