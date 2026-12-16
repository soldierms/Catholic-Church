// The Events, Gallery and Executives sections are placeholders for the
// database: the page ships with loading skeletons only, and everything shown
// comes from Supabase, managed by staff at /admin.html. Each section ends in
// exactly one of three states:
//   - the rows from the database,
//   - its "nothing posted yet" notice when the table is empty, or
//   - a "couldn't load" notice when the database can't be reached.
document.addEventListener("DOMContentLoaded", function () {
  var STORAGE = (window.SUPABASE_URL || "") + "/storage/v1/object/public/gallery/";

  // ---- shared section state handling ----
  function errorNotice(list) {
    var id = list.id + "-error";
    var el = document.getElementById(id);
    if (!el) {
      el = document.createElement("div");
      el.className = "notice";
      el.id = id;
      el.setAttribute("role", "status");
      el.innerHTML =
        "<p><strong>We couldn't load this right now.</strong> Please refresh the page in a moment.</p>";
      list.parentNode.insertBefore(el, list.nextSibling);
    }
    return el;
  }

  // state: "rows" | "empty" | "error"
  function settle(list, empty, state) {
    list.removeAttribute("aria-busy");
    list.querySelectorAll(".skeleton").forEach(function (s) { s.remove(); });
    list.hidden = state !== "rows";
    if (empty) empty.hidden = state !== "empty";
    if (state === "error") errorNotice(list).hidden = false;
  }

  var sections = [];
  function section(listId, emptyId) {
    var list = document.getElementById(listId);
    if (!list) return null;
    var s = { list: list, empty: document.getElementById(emptyId) };
    sections.push(s);
    return s;
  }

  var events = section("events-list", "events-empty");
  var gallery = section("gallery-dynamic", "gallery-empty");
  var clergy = section("clergy-list", "clergy-empty");
  var officers = section("officers-list", "officers-empty");
  var ministries = section("ministries-list", "ministries-empty");
  var staff = section("staff-list", "staff-empty");

  // Page text and photos marked data-content / data-content-href in the HTML
  // can be changed in the admin. The HTML holds the original wording, which
  // stays whenever the admin has not changed an item or the database can't
  // be reached.
  var contentEls = document.querySelectorAll("[data-content], [data-content-href]");
  // Contact page "reason" chips: each starts an email to the address on the
  // Email card (so an address changed in the admin is used), with the chip's
  // topic as the subject. Re-run after the admin's saved chips are applied.
  function wireReasonChips() {
    var emailLink = document.querySelector('[data-content-href="contact.email.address"]');
    var address = emailLink ? (emailLink.getAttribute("href") || "").replace(/^mailto:/, "").split("?")[0] : "";
    if (!address) return;
    document.querySelectorAll(".reason-row .reason-chip").forEach(function (chip) {
      var topic = chip.textContent.replace(/\s+/g, " ").trim();
      if (!topic) return;
      var link = chip;
      if (chip.tagName !== "A") {
        link = document.createElement("a");
        link.className = chip.className;
        link.textContent = topic;
        chip.replaceWith(link);
      }
      link.href = "mailto:" + address +
        "?subject=" + encodeURIComponent(topic) +
        "&body=" + encodeURIComponent("Hello,\n\nI'm getting in touch about: " + topic + ".\n\n");
      link.title = "Email us about " + topic.toLowerCase();
      link.setAttribute("aria-label", "Email us about " + topic.toLowerCase());
    });
  }
  wireReasonChips();
  function contentDone() {
    document.documentElement.classList.remove("content-pending");
    wireReasonChips();
  }
  if (!sections.length && !contentEls.length) return contentDone();

  // The Supabase library is loaded from a CDN; if it is blocked or offline,
  // say so instead of leaving skeletons spinning forever.
  if (typeof supabase === "undefined" || !window.SUPABASE_URL) {
    sections.forEach(function (s) { settle(s.list, s.empty, "error"); });
    return contentDone();
  }
  var client = supabase.createClient(window.SUPABASE_URL, window.SUPABASE_ANON_KEY);

  function imageUrl(value) {
    // Uploaded through the admin -> a path inside the storage bucket;
    // anything else (images/..., https://...) is used as written.
    return /^(https?:|images\/|\/)/.test(value) ? value : STORAGE + value;
  }
  function hrefFor(kind, value) {
    if (kind === "phone") return "tel:" + value.replace(/[^\d+]/g, "");
    if (kind === "email") return "mailto:" + value.trim();
    return value.trim();
  }
  function applyContent(map) {
    document.querySelectorAll("[data-content]").forEach(function (el) {
      var key = el.getAttribute("data-content");
      if (!Object.prototype.hasOwnProperty.call(map, key)) return;
      var value = map[key];
      var type = el.getAttribute("data-type") || "text";
      if (type === "image") {
        if (value) el.src = imageUrl(value);
      } else if (type === "lines") {
        // One chip per line, styled like the chips the page shipped with.
        var sample = el.firstElementChild;
        var chipClass = sample ? sample.className : "";
        el.innerHTML = "";
        value.split("\n").map(function (l) { return l.trim(); }).filter(Boolean).forEach(function (line) {
          var chip = document.createElement("span");
          if (chipClass) chip.className = chipClass;
          chip.textContent = line;
          el.appendChild(chip);
        });
      } else if (type === "milestones") {
        // Saved as a JSON list of { when, title, text }.
        var items;
        try { items = JSON.parse(value); } catch (e) { return; }
        if (!Array.isArray(items)) return;
        el.innerHTML = "";
        items.forEach(function (m) {
          var item = document.createElement("div");
          item.className = "timeline-item";
          var inner = document.createElement("div");
          [["span", "yr", m.when], ["h4", "", m.title], ["p", "content-long", m.text]].forEach(function (part) {
            if (!part[2]) return;
            var node = document.createElement(part[0]);
            if (part[1]) node.className = part[1];
            node.textContent = part[2];
            inner.appendChild(node);
          });
          item.appendChild(inner);
          el.appendChild(item);
        });
      } else {
        el.textContent = value;
        if (type === "long") el.classList.add("content-long");
      }
    });
    document.querySelectorAll("[data-content-href]").forEach(function (el) {
      var key = el.getAttribute("data-content-href");
      if (!Object.prototype.hasOwnProperty.call(map, key) || !map[key].trim()) return;
      el.href = hrefFor(el.getAttribute("data-href-type"), map[key]);
    });
  }
  if (contentEls.length) {
    client
      .from("site_content")
      .select("key,value")
      .then(
        function (result) {
          var map = {};
          (result.data || []).forEach(function (row) { map[row.key] = row.value; });
          applyContent(map);
          contentDone();
        },
        contentDone
      );
  }

  // A table that has not been created yet reads as "nothing posted yet",
  // not as an outage.
  function isMissingTable(error) {
    return error && (error.code === "PGRST205" || error.code === "42P01");
  }

  function load(table, order, onRows, sectionsForTable) {
    var query = client.from(table).select("*");
    order.forEach(function (o) { query = query.order(o, { ascending: true }); });
    query.then(
      function (result) {
        if (result.error && !isMissingTable(result.error)) {
          sectionsForTable.forEach(function (s) { settle(s.list, s.empty, "error"); });
          return;
        }
        onRows(result.data || []);
      },
      function () {
        sectionsForTable.forEach(function (s) { settle(s.list, s.empty, "error"); });
      }
    );
  }

  function fill(s, rows, render) {
    if (!rows.length) return settle(s.list, s.empty, "empty");
    settle(s.list, s.empty, "rows");
    s.list.innerHTML = "";
    rows.forEach(function (row) { s.list.appendChild(render(row)); });
  }

  // ---- Events ----
  function formatEventDate(dateStr, timeStr) {
    var parts = dateStr.split("-").map(Number);
    var date = new Date(parts[0], parts[1] - 1, parts[2]);
    var label = date.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
    return timeStr ? label + " · " + timeStr : label;
  }

  if (events) {
    load("events", ["event_date"], function (rows) {
      fill(events, rows, function (event) {
        var card = document.createElement("div");
        card.className = "card";
        var pill = document.createElement("span");
        pill.className = "lang";
        pill.textContent =
          formatEventDate(event.event_date, event.event_time) +
          (event.location ? " · " + event.location : "");
        var title = document.createElement("h3");
        title.textContent = event.title;
        card.appendChild(pill);
        card.appendChild(title);
        if (event.description) {
          var description = document.createElement("p");
          description.textContent = event.description;
          card.appendChild(description);
        }
        return card;
      });
    }, [events]);
  }

  // ---- Gallery ----
  if (gallery) {
    load("gallery_photos", ["sort_order", "created_at"], function (rows) {
      fill(gallery, rows, function (photo) {
        var tile = document.createElement("div");
        tile.className = "gallery-item has-photo";
        var img = document.createElement("img");
        img.src = STORAGE + photo.image_path;
        img.alt = photo.caption || "";
        img.loading = "lazy";
        var caption = document.createElement("span");
        caption.textContent = photo.caption || "";
        tile.appendChild(img);
        tile.appendChild(caption);
        return tile;
      });
      if (rows.length && window.GCCWireGalleryTiles) window.GCCWireGalleryTiles();
    }, [gallery]);
  }

  // ---- Executives ----
  function initials(name) {
    return name
      .replace(/^((rev|fr|mr|mrs|ms|dr|very)\.?|nana)\s+/gi, "")
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map(function (w) { return w.charAt(0).toUpperCase(); })
      .join("");
  }

  function staffCard(row) {
    var card = document.createElement("div");
    card.className = "staff-card exec-card";

    var avatar = document.createElement("div");
    avatar.className = "staff-avatar exec-portrait";
    if (row.photo_path) {
      var img = document.createElement("img");
      img.src = STORAGE + row.photo_path;
      img.alt = row.name;
      // Loaded eagerly (only a handful): a broken photo then turns into
      // initials right away instead of when scrolled into view.
      img.addEventListener("error", function () {
        // No photo after all: plain initials badge, no longer clickable.
        avatar.classList.remove("has-img");
        ["role", "tabindex", "aria-label", "data-lightbox-group"].forEach(function (a) {
          avatar.removeAttribute(a);
        });
        avatar.textContent = initials(row.name);
      });
      avatar.setAttribute("data-caption", row.name + " · " + row.role);
      avatar.classList.add("has-img");
      avatar.appendChild(img);
    } else {
      avatar.textContent = initials(row.name);
    }

    var name = document.createElement("h4");
    name.textContent = row.name;
    var role = document.createElement("div");
    role.className = "role";
    role.textContent = row.role;

    card.appendChild(avatar);
    card.appendChild(name);
    card.appendChild(role);
    if (row.bio) {
      var bio = document.createElement("p");
      bio.className = "bio";
      bio.textContent = row.bio;
      card.appendChild(bio);
    }
    return card;
  }

  // ---- Ministries ----
  if (ministries) {
    load("ministries", ["sort_order", "created_at"], function (rows) {
      var n = 0;
      fill(ministries, rows, function (row) {
        n += 1;
        var item = document.createElement("div");
        item.className = "min-item";
        var num = document.createElement("div");
        num.className = "num";
        num.textContent = (n < 10 ? "0" : "") + n;
        var body = document.createElement("div");
        var name = document.createElement("h3");
        name.textContent = row.name;
        body.appendChild(name);
        if (row.description) {
          var description = document.createElement("p");
          description.textContent = row.description;
          body.appendChild(description);
        }
        item.appendChild(num);
        item.appendChild(body);
        return item;
      });
    }, [ministries]);
  }

  // ---- Parish staff ----
  if (staff) {
    load("parish_staff", ["sort_order", "created_at"], function (rows) {
      fill(staff, rows, function (row) {
        var card = document.createElement("div");
        card.className = "staff-card";
        var avatar = document.createElement("div");
        avatar.className = "staff-avatar";
        avatar.textContent = initials(row.name);
        var name = document.createElement("h4");
        name.textContent = row.name;
        var role = document.createElement("div");
        role.className = "role";
        role.textContent = row.role;
        card.appendChild(avatar);
        card.appendChild(name);
        card.appendChild(role);
        var contact = (row.contact || "").trim();
        if (contact) {
          var isEmail = contact.indexOf("@") > 0;
          var isPhone = !isEmail && /^[\d\s()+.-]{7,}$/.test(contact);
          var link = document.createElement(isEmail || isPhone ? "a" : "span");
          link.className = "mail";
          link.textContent = contact;
          if (isEmail) link.href = "mailto:" + contact;
          if (isPhone) link.href = "tel:" + contact.replace(/[^\d+]/g, "");
          card.appendChild(link);
        }
        return card;
      });
    }, [staff]);
  }

  var execSections = [clergy, officers].filter(Boolean);
  if (execSections.length) {
    load("executives", ["sort_order", "created_at"], function (rows) {
      if (clergy) fill(clergy, rows.filter(function (r) { return r.category === "clergy"; }), staffCard);
      if (officers) fill(officers, rows.filter(function (r) { return r.category !== "clergy"; }), staffCard);
      if (window.GCCWireGalleryTiles) window.GCCWireGalleryTiles();
    }, execSections);
  }
});
