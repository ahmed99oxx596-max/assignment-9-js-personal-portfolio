Instinct:
[script.js 1/7]
/* ==========================================================================
   Personal Portfolio - interactions
   Written by hand in plain JavaScript (no framework, no Bootstrap JS).

   Contents
   1. Theme switch        -> adds / removes the "dark" class on <html>
   2. Scroll spy          -> the navbar link of the section in view is active
   3. Portfolio filter    -> filters the project cards
   4. Testimonials        -> custom carousel (arrows, dots, no autoplay)
   5. Customizer          -> gear button opens a sidebar for colours + font
   6. Scroll to top       -> floating button appears after scrolling
   7. Mobile menu         -> small extra: opens the off-canvas navbar on phones

   Every block below is independent: each one looks up its own elements and
   attaches its own listeners, so a block can be removed without breaking
   the others.
   ========================================================================== */

(function () {
  "use strict";

  /* ------------------------------------------------------------------
     Small helpers
     ------------------------------------------------------------------ */

  var $ = function (selector, scope) {
    return (scope || document).querySelector(selector);
  };

  var $$ = function (selector, scope) {
    return Array.prototype.slice.call(
      (scope || document).querySelectorAll(selector)
    );
  };

  // Reading from localStorage can throw (private mode, blocked cookies),
  // so every access is wrapped.
  var storage = {
    get: function (key) {
      try {
        return window.localStorage.getItem(key);
      } catch (error) {
        return null;
      }
    },
    set: function (key, value) {
      try {
        window.localStorage.setItem(key, value);
      } catch (error) {
        /* saving is a nice-to-have, never break the page for it */
      }
    },
  };

  /* ==================================================================
     1. THEME SWITCH (dark / light)
     The whole colour scheme is driven by one class on <html>:
     every "dark:" rule in style.css only applies inside html.dark.
     So switching theme = toggling that single class.
     ================================================================== */

  var Theme = {
    root: document.documentElement,
    button: $("#theme-toggle-button"),

    init: function () {
      // If the visitor picked a theme before, use it. Otherwise keep the
      // default that is already written on the <html> tag (dark).
      var saved = storage.get("theme");
      if (saved === "light" || saved === "dark") {
        this.apply(saved, false);
      } else {
        this.syncButton();
      }

      var self = this;
      if (this.button) {
        this.button.addEventListener("click", function () {
          var next = self.root.classList.contains("dark") ? "light" : "dark";
          self.apply(next, true);
        });
      }
    },

    // apply("dark") -> dark theme, apply("light") -> light theme
    apply: function (theme, save) {
      this.root.classList.toggle("dark", theme === "dark");
      if (save) {
        storage.set("theme", theme);
      }
      this.syncButton();
    },

    // Keep the switch's accessibility state in step with the theme.
    syncButton: function () {

   if (!this.button) return;
      var isDark = this.root.classList.contains("dark");
      this.button.setAttribute("aria-pressed", isDark ? "true" : "false");
      this.button.setAttribute(
        "aria-label",
        isDark ? "التبديل إلى الوضع الفاتح" : "التبديل إلى الوضع الداكن"
      );
    },
  };

 
  var ScrollSpy = {
    header: $("#header"),
    links: [],
    sections: [],

    init: function () {
      var self = this;

      // Build a list of { link, section } pairs from the navbar links.
      // Only links that point at an existing id (#about, #portfolio, ...)
      // are taken, so the theme switch button in the navbar is ignored.
      $$(".nav-links a").forEach(function (link) {
        var id = link.getAttribute("href");
        if (!id || id.charAt(0) !== "#") return;
        var section = document.querySelector(id);
        if (!section) return;
        self.links.push(link);
        self.sections.push(section);
      });

      if (!this.sections.length) return;

      this.update();
    },

    // Called on every scroll (throttled by the scroll listener).
    update: function () {
      if (!this.sections.length) return;

      var headerHeight = this.header ? this.header.offsetHeight : 0;
      // A section counts as "current" once its top edge has passed the line
      // just below the fixed navbar, plus a little breathing room.
      var line = window.scrollY + headerHeight + 100;

      var currentIndex = 0;
      for (var i = 0; i < this.sections.length; i++) {
        if (this.sections[i].offsetTop <= line) {
          currentIndex = i;
        }
      }

      // At the very bottom of the page, the last section is the one in view.
      var atBottom =
        window.innerHeight + window.scrollY >=
        document.body.offsetHeight - 2;
      if (atBottom) {
        currentIndex = this.sections.length - 1;
      }

      this.setActive(currentIndex);
    },

    setActive: function (index) {
      for (var i = 0; i < this.links.length; i++) {
        this.links[i].classList.toggle("active", i === index);
      }
    },
  };

  
  var PortfolioFilter = {
    // Class lists are kept in one place so the button style is easy to change.
    BASE: "portfolio-filter px-8 py-3 rounded-xl font-bold transition-all duration-300",
    ACTIVE:
      " bg-linear-to-r from-primary to-secondary text-white shadow-lg shadow-primary/50",
    IDLE:
      " bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700",

    init: function () {
      var self = this;


      this.buttons = $$("#portfolio-filters .portfolio-filter");
      this.items = $$("#portfolio-grid .portfolio-item");
      if (!this.buttons.length || !this.items.length) return;

      this.buttons.forEach(function (button) {
        button.addEventListener("click", function () {
          self.filter(button.getAttribute("data-filter"));
        });
      });
    },

    filter: function (category) {
      var self = this;

      // 1. highlight the clicked button, reset the others
      this.buttons.forEach(function (button) {
        var isActive = button.getAttribute("data-filter") === category;
        button.className =
          self.BASE + (isActive ? self.ACTIVE : self.IDLE);
        button.classList.toggle("active", isActive);
        button.setAttribute("aria-pressed", isActive ? "true" : "false");
      });

      // 2. show or hide the matching cards
      this.items.forEach(function (item) {
        var matches =
          category === "all" || item.getAttribute("data-category") === category;
        item.classList.toggle("is-hidden", !matches);
      });
    },
  };

  /* ==================================================================
     4. TESTIMONIALS CAROUSEL
     The cards sit in one flex row inside an overflow-hidden window.
     Moving the carousel = translating that row by (index * card width).
     ================================================================== */

  var Carousel = {
    track: $("#testimonials-carousel"),
    cards: [],
    dots: [],
    visibleCards: 3, // how many cards fit on a wide screen
    index: 0,
    step: 0, // width of one card, in pixels
    direction: 1, // 1 in RTL (positive X moves the row to the right)

    init: function () {
      if (!this.track) return;

      this.cards = $$(".testimonial-card", this.track);
      this.dots = $$(".carousel-indicator");
      if (this.cards.length <= this.visibleCards) return;

      var self = this;

      // In a right-to-left page the first card sits on the right edge, so the
      // row has to move to the right to reveal the cards after it.
      this.direction =
        getComputedStyle(document.documentElement).direction === "rtl" ? 1 : -1;

      var next = $("#next-testimonial");
      var prev = $("#prev-testimonial");
      if (next) next.addEventListener("click", function () { self.next(); });
      if (prev) prev.addEventListener("click", function () { self.prev(); });

      this.dots.forEach(function (dot, i) {
        dot.addEventListener("click", function () { self.goTo(i); });
      });

      // Card width depends on the viewport, so re-measure when it changes.
      window.addEventListener("resize", function () {
        self.measure();
        self.goTo(self.index, false);
      });

      this.measure();
      this.goTo(0, false);
    },

    // The last position where the row still shows a full set of cards.
    get maxIndex() {
      return Math.max(0, this.cards.length - this.visibleCards);
    },

    measure: function () {
      if (this.cards.length) {
        this.step = this.cards[0].getBoundingClientRect().width;
      }
    },

    next: function () {
      this.goTo(this.index + 1);
    },

    prev: function () {
      this.goTo(this.index - 1);
    },

    // Moves to a position, wrapping around at both ends.
    goTo: function (index, animate) {
      var count = this.maxIndex + 1;
      this.index = ((index % count) + count) % count;

      var offset = this.direction * this.index * this.step;

      if (animate === false) {
        // temporarily switch off the CSS transition for instant repositioning
        this.track.style.transition = "none";
        this.track.style.transform = "translateX(" + offset + "px)";
        // force the browser to apply it before the transition comes back
        void this.track.offsetWidth;
        this.track.style.transition = "";
      } else {
        this.track.style.transform = "translateX(" + offset + "px)";
      }

      this.updateDots();
    },

    updateDots: function () {
      var active = this.index;
      this.dots.forEach(function (dot, i) {
        var isActive = i === active;
        dot.classList.toggle("active", isActive);
        dot.classList.toggle("bg-accent", isActive);
        dot.classList.toggle("scale-125", isActive);
        dot.classList.toggle("bg-slate-400", !isActive);
        dot.classList.toggle("dark:bg-slate-600", !isActive);
        dot.setAttribute("aria-selected", isActive ? "true" : "false");
      });
    },
  };

  /* ==================================================================
     5. CUSTOMIZER SIDEBAR (gear button)
     Two settings: accent colours and font.
     Colours are written as CSS variables on <html>, which every
     "bg-primary" / "text-accent" rule in style.css already reads.
     ================================================================== */

  var PALETTES = [
    { name: "Purple Blue", primary: "#6366f1", secondary: "#8b5cf6", accent: "#a855f7" },
    { name: "Pink Orange", primary: "#ec4899", secondary: "#f97316", accent: "#fb923c" },
    { name: "Green Emerald", primary: "#10b981", secondary: "#059669", accent: "#34d399" },
    { name: "Blue Cyan", primary: "#3b82f6", secondary: "#06b6d4", accent: "#22d3ee" },
    { name: "Red Rose", primary: "#ef4444", secondary: "#f43f5e", accent: "#fb7185" },
    { name: "Amber Orange", primary: "#f59e0b", secondary: "#ea580c", accent: "#fbbf24" },
  ];

  var Customizer = {
    root: document.documentElement,
    sidebar: $("#settings-sidebar"),
    toggle: $("#settings-toggle"),
    closeButton: $("#close-settings"),
    resetButton: $("#reset-settings"),
    colorGrid: $("#theme-colors-grid"),
    fontButtons: [],

    init: function () {
      if (!this.sidebar) return;

      var self = this;

      // --- open / close ---------------------------------------------
      if (this.toggle) {
        this.toggle.addEventListener("click", function () {
          self.setOpen(!self.isOpen());
        });
      }
      if (this.closeButton) {
        this.closeButton.addEventListener("click", function () {
          self.setOpen(false);
        });
      }
      document.addEventListener("keydown", function (event) {
        if (event.key === "Escape" && self.isOpen()) {
          self.setOpen(false);
        }
      });

      // --- colours ---------------------------------------------------
      this.buildColorButtons();
      var savedPalette = storage.get("selectedTheme");
      if (savedPalette) {
        try {



          this.applyPalette(JSON.parse(savedPalette), false);
        } catch (error) {
          /* corrupted value: fall back to the design's own colours */
        }
      } else {
        // Nothing saved yet: the design's own colours are the first palette,
        // so only the swatch needs marking (no CSS variable has to change).
        this.markSwatch(PALETTES[0]);
      }

      // --- fonts -----------------------------------------------------
      this.fontButtons = $$(".font-option");
      this.fontButtons.forEach(function (button) {
        button.addEventListener("click", function () {
          self.applyFont(button.getAttribute("data-font"));
        });
      });

      this.applyFont(storage.get("selectedFont") || "tajawal", false);

      // --- reset -----------------------------------------------------
      if (this.resetButton) {
        this.resetButton.addEventListener("click", function () {
          self.applyPalette(PALETTES[0]);
          self.applyFont("tajawal");
        });
      }
    },

    isOpen: function () {
      return !this.sidebar.classList.contains("translate-x-full");
    },

    // The sidebar is parked off-screen by "translate-x-full" in the HTML.
    setOpen: function (open) {
      this.sidebar.classList.toggle("translate-x-full", !open);
      this.sidebar.setAttribute("aria-hidden", open ? "false" : "true");
      if (this.toggle) {
        this.toggle.setAttribute("aria-expanded", open ? "true" : "false");
      }
    },

    // One round swatch per palette, drawn with a two-colour gradient.
    buildColorButtons: function () {
      if (!this.colorGrid) return;
      var self = this;

      this.colorGrid.innerHTML = "";

      PALETTES.forEach(function (palette, index) {
        var button = document.createElement("button");
        button.type = "button";
        button.title = palette.name;
        button.setAttribute("aria-label", palette.name);
        button.className =
          "color-swatch w-12 h-12 rounded-full cursor-pointer transition-transform hover:scale-110 border-2 border-slate-200 dark:border-slate-700 hover:border-primary shadow-sm";
        button.style.background =
          "linear-gradient(135deg, " + palette.primary + ", " + palette.secondary + ")";
        button.addEventListener("click", function () {
          self.applyPalette(palette);
        });
        self.colorGrid.appendChild(button);
      });
    },

    // Write the palette into CSS variables on <html> and remember it.
    applyPalette: function (palette, save) {
      if (!palette) return;

      this.root.style.setProperty("--color-primary", palette.primary);
      this.root.style.setProperty("--color-secondary", palette.secondary);
      this.root.style.setProperty("--color-accent", palette.accent);

      if (save !== false) {
        storage.set("selectedTheme", JSON.stringify(palette));
      }

      this.markSwatch(palette);
    },

    // Puts the "selected" look on the swatch that matches a palette.
    markSwatch: function (palette) {
      var swatches = $$(".color-swatch", this.colorGrid);
      swatches.forEach(function (swatch, i) {
        var isActive =
          PALETTES[i].primary === palette.primary &&
          PALETTES[i].secondary === palette.secondary;


        swatch.classList.toggle("ring-2", isActive);
        swatch.classList.toggle("ring-offset-2", isActive);
        swatch.classList.toggle("ring-primary", isActive);
        swatch.classList.toggle("border-primary", isActive);
        swatch.setAttribute("aria-pressed", isActive ? "true" : "false");
      });
    },

    // Swap the font class on <body> (font-tajawal / font-cairo / ...).
    applyFont: function (fontName, save) {
      if (!fontName) return;

      document.body.classList.remove(
        "font-tajawal",
        "font-alexandria",
        "font-cairo"
      );
      document.body.classList.add("font-" + fontName);

      if (save !== false) {
        storage.set("selectedFont", fontName);
      }

      this.fontButtons.forEach(function (button) {
        var isActive = button.getAttribute("data-font") === fontName;
        button.classList.toggle("active", isActive);
        button.setAttribute("aria-checked", isActive ? "true" : "false");
      });
    },
  };

  /* ==================================================================
     6. SCROLL TO TOP BUTTON
     Hidden at the top of the page, appears once the visitor scrolls.
     ================================================================== */

  var ScrollToTop = {
    button: $("#scroll-to-top"),
    threshold: 400, // pixels scrolled before the button shows up

    init: function () {
      if (!this.button) return;
      var self = this;

      this.button.addEventListener("click", function () {
        window.scrollTo({ top: 0, behavior: "smooth" });
      });

      this.update();
    },

    update: function () {
      var show = window.scrollY > this.threshold;
      this.button.classList.toggle("opacity-100", show);
      this.button.classList.toggle("visible", show);
      this.button.classList.toggle("opacity-0", !show);
      this.button.classList.toggle("invisible", !show);
    },
  };

  /* ==================================================================
     7. MOBILE MENU  (small extra, not part of the reference design)
     Below 1024px the navbar links become an off-canvas panel, so this
     button opens and closes it.
     ================================================================== */

  var MobileMenu = {
    button: $("#mobile-menu-toggle"),
    links: null,

    init: function () {
      if (!this.button) return;
      var self = this;
      this.links = $(".nav-links");

      this.button.addEventListener("click", function () {
        self.toggle();
      });

      // tapping a link closes the panel again
      if (this.links) {
        $$("a", this.links).forEach(function (link) {
          link.addEventListener("click", function () {
            self.close();
          });
        });
      }
    },

    toggle: function () {
      var open = !this.links.classList.contains("active");
      this.links.classList.toggle("active", open);
      this.button.setAttribute("aria-expanded", open ? "true" : "false");
      var icon = $("i", this.button);
      if (icon) {
        icon.className = open ? "fa-solid fa-xmark text-xl" : "fa-solid fa-bars text-xl";
      }
    },

    close: function () {
      if (!this.links) return;
      this.links.classList.remove("active");
      this.button.setAttribute("aria-expanded", "false");


      var icon = $("i", this.button);
      if (icon) icon.className = "fa-solid fa-bars text-xl";
    },
  };

 
  Theme.init();
  ScrollSpy.init();
  PortfolioFilter.init();
  Carousel.init();
  Customizer.init();
  ScrollToTop.init();
  MobileMenu.init();

  // One scroll listener drives the two features that react to scrolling.
  // requestAnimationFrame keeps it cheap: the work runs at most once per frame.
  var ticking = false;

  function onScroll() {
    if (ticking) return;
    ticking = true;

    window.requestAnimationFrame(function () {
      ScrollSpy.update();
      ScrollToTop.update();
      ticking = false;
    });
  }

  window.addEventListener("scroll", onScroll, { passive: true });

  // The layout can shift after fonts and images load, which changes the
  // position of every section, so measure once more when the page is ready.
  window.addEventListener("load", function () {
    ScrollSpy.update();
    Carousel.measure();
    Carousel.goTo(Carousel.index, false);
  });
})();