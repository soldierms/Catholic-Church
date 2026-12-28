// The Events, Gallery and Executives sections are placeholders for the
// database: the page ships with loading skeletons only, and everything shown
// comes from Supabase, managed by staff at /admin.html. Each section ends in
// exactly one of three states:
//   - the rows from the database,
//   - its "nothing posted yet" notice when the table is empty, or
//   - a "couldn't load" notice when the database can't be reached.
document.addEventListener("DOMContentLoaded", function () {
  // ---- Our Story milestones: an icon tile beside each card ----
  // Icons follow the order of the milestones (repeating if more are added
  // in the admin), so the page needs no extra markup for them.
  var TIMELINE_ICONS = [
    '<path d="M24 6v36M14 16h20"/><path d="M34 40V31M31.5 31h5v9h-5z"/><path d="M34 25.5c1.6 1.4 2.2 2.6 2.2 3.6a2.2 2.2 0 0 1-4.4 0c0-1 .6-2.2 2.2-3.6Z" fill="#c6a15b" stroke="#a9843e" stroke-width="1.6"/>',
    '<circle cx="24" cy="15" r="5"/><circle cx="12" cy="19" r="4"/><circle cx="36" cy="19" r="4"/><path d="M15 38v-4a9 9 0 0 1 18 0v4M4 38v-3a7 7 0 0 1 9-6.7M44 38v-3a7 7 0 0 0-9-6.7"/>',
    '<path d="M24 4v8M20 8h8M10 22l14-10 14 10M12 21v19h24V21"/><path d="M20 40v-8a4 4 0 0 1 8 0v8"/>',
    '<circle cx="11" cy="37" r="5"/><circle cx="37" cy="37" r="5"/><path d="M15 33 40 9M33 33 8 9"/>',
    '<path d="M24 42V24"/><path d="M24 26c0-9 6-14 16-14 0 10-6 15-16 14Z" fill="#6b7a3a" stroke="#56632d"/><path d="M24 30c0-7-4.5-11-13-11 0 8 4.5 12 13 11Z" fill="#6b7a3a" stroke="#56632d"/>',
  ];
  function decorateTimeline() {
    document.querySelectorAll(".timeline").forEach(function (list) {
      Array.prototype.forEach.call(list.querySelectorAll(".timeline-item"), function (item, i) {
        if (item.querySelector(".tl-icon")) return;
        var body = item.firstElementChild;
        var tile = document.createElement("span");
        tile.className = "tl-icon";
        tile.setAttribute("aria-hidden", "true");
        tile.innerHTML = '<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">' + TIMELINE_ICONS[i % TIMELINE_ICONS.length] + "</svg>";
        item.insertBefore(tile, body);
        if (body) body.classList.add("tl-body");
      });
    });
  }
  decorateTimeline();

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
  // Contact page "reason" chips: each picks its topic in the message form
  // below and jumps there (works on any device, unlike mailto links). They
  // are re-wired after the admin's saved chips replace the built-in ones.
  var messageForm = document.getElementById("message-form");
  var topicSelect = document.getElementById("msg-topic");
  function wireReasonChips() {
    var chips = document.querySelectorAll(".reason-row .reason-chip");
    if (!chips.length) return;
    var topics = [];
    chips.forEach(function (chip) {
      var topic = chip.textContent.replace(/\s+/g, " ").trim();
      if (!topic) return;
      topics.push(topic);
      var link = chip;
      if (chip.tagName !== "A") {
        link = document.createElement("a");
        link.className = chip.className;
        link.textContent = topic;
        chip.replaceWith(link);
      }
      link.href = "#message";
      link.setAttribute("data-topic", topic);
      link.setAttribute("aria-label", "Send us a message about " + topic.toLowerCase());
    });
    if (topicSelect) {
      var chosen = topicSelect.value;
      topicSelect.innerHTML = "";
      [""].concat(topics, ["Something else"]).forEach(function (t) {
        var opt = document.createElement("option");
        opt.value = t;
        opt.textContent = t || "Choose a topic (optional)";
        topicSelect.appendChild(opt);
      });
      if (chosen && topics.concat(["Something else"]).indexOf(chosen) >= 0) topicSelect.value = chosen;
    }
  }
  var reasonRow = document.querySelector(".reason-row");
  if (reasonRow && messageForm) {
    reasonRow.addEventListener("click", function (event) {
      var chip = event.target.closest(".reason-chip[data-topic]");
      if (!chip) return;
      event.preventDefault();
      if (topicSelect) topicSelect.value = chip.getAttribute("data-topic");
      messageForm.scrollIntoView({ behavior: "smooth", block: "start" });
      var first = document.getElementById("msg-name");
      if (first) setTimeout(function () { first.focus({ preventScroll: true }); }, 450);
    });
  }
  wireReasonChips();

  // ---- Contact page message form ----
  // Set up before anything that can return early, so the Send button is
  // always handled here: if the browser submitted the form itself, the
  // visitor's details would end up in the page address.
  if (messageForm) {
    var status = document.getElementById("msg-status");
    var submitBtn = document.getElementById("msg-submit");
    var messageClient = null;
    var getClient = function () {
      if (!messageClient && typeof supabase !== "undefined" && window.SUPABASE_URL) {
        messageClient = supabase.createClient(window.SUPABASE_URL, window.SUPABASE_ANON_KEY);
      }
      return messageClient;
    };
    var val = function (id) { return document.getElementById(id).value.trim(); };
    var say = function (text, kind) {
      status.textContent = text;
      status.className = "message-status" + (kind ? " is-" + kind : "");
    };
    var failed = function () {
      var emailLink = document.querySelector('[data-content-href="contact.email.address"]');
      var address = emailLink ? emailLink.getAttribute("href").replace(/^mailto:/, "") : "";
      say("Sorry, your message couldn't be sent just now." + (address ? " Please email us at " + address + " instead." : " Please try again later."), "error");
    };
    messageForm.addEventListener("submit", function (event) {
      event.preventDefault();
      var data = {
        name: val("msg-name"),
        email: val("msg-email") || null,
        phone: val("msg-phone") || null,
        topic: val("msg-topic") || null,
        message: val("msg-message"),
      };
      if (val("msg-website")) { // filled only by bots: pretend it worked
        messageForm.reset();
        return say("Thank you, your message has been sent.", "ok");
      }
      if (!data.name) return say("Please add your name.", "error");
      if (!data.email && !data.phone) return say("Please add an email or a phone number so we can reply.", "error");
      if (data.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email)) return say("That email address doesn't look right.", "error");
      if (!data.message) return say("Please write a short message.", "error");

      var db = getClient();
      if (!db) return failed();
      submitBtn.disabled = true;
      say("Sending…");
      db.from("messages").insert(data).then(
        function (result) {
          submitBtn.disabled = false;
          if (result.error) return failed();
          messageForm.reset();
          say("Thank you, " + data.name.split(" ")[0] + ". Your message has been sent and someone will get back to you soon.", "ok");
        },
        function () {
          submitBtn.disabled = false;
          failed();
        }
      );
    });
  }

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
        decorateTimeline();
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
