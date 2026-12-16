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
  if (!sections.length) return;

  // The Supabase library is loaded from a CDN; if it is blocked or offline,
  // say so instead of leaving skeletons spinning forever.
  if (typeof supabase === "undefined" || !window.SUPABASE_URL) {
    sections.forEach(function (s) { settle(s.list, s.empty, "error"); });
    return;
  }
  var client = supabase.createClient(window.SUPABASE_URL, window.SUPABASE_ANON_KEY);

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

  var execSections = [clergy, officers].filter(Boolean);
  if (execSections.length) {
    load("executives", ["sort_order", "created_at"], function (rows) {
      if (clergy) fill(clergy, rows.filter(function (r) { return r.category === "clergy"; }), staffCard);
      if (officers) fill(officers, rows.filter(function (r) { return r.category !== "clergy"; }), staffCard);
      if (window.GCCWireGalleryTiles) window.GCCWireGalleryTiles();
    }, execSections);
  }
});
