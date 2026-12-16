document.addEventListener("DOMContentLoaded", function () {
  if (typeof supabase === "undefined" || !window.SUPABASE_URL) return;
  var client = supabase.createClient(window.SUPABASE_URL, window.SUPABASE_ANON_KEY);

  var loginView = document.getElementById("login-view");
  var dashboardView = document.getElementById("dashboard-view");
  var loginForm = document.getElementById("login-form");
  var loginError = document.getElementById("login-error");
  var userEmailEl = document.getElementById("admin-user-email");
  var logoutBtn = document.getElementById("logout-btn");

  function showLoggedIn(session) {
    loginView.hidden = true;
    dashboardView.hidden = false;
    userEmailEl.textContent = session.user.email;
    loadEvents();
    loadPhotos();
    loadExecs();
    ministriesManager.load();
    staffManager.load();
    loadMessages();
    document.querySelectorAll(".page-editor").forEach(function (el) { buildPageEditor(el); });
  }
  function showLoggedOut() {
    loginView.hidden = false;
    dashboardView.hidden = true;
  }

  client.auth.getSession().then(function (result) {
    if (result.data.session) showLoggedIn(result.data.session);
    else showLoggedOut();
  });

  client.auth.onAuthStateChange(function (event, session) {
    if (session) showLoggedIn(session);
    else showLoggedOut();
  });

  loginForm.addEventListener("submit", function (event) {
    event.preventDefault();
    loginError.hidden = true;
    var email = document.getElementById("login-email").value.trim();
    var password = document.getElementById("login-password").value;
    client.auth.signInWithPassword({ email: email, password: password }).then(function (result) {
      if (result.error) {
        loginError.textContent = result.error.message;
        loginError.hidden = false;
      }
    });
  });

  logoutBtn.addEventListener("click", function () {
    client.auth.signOut();
  });

  // ---- Tabs ----
  document.querySelectorAll(".admin-tab").forEach(function (tab) {
    tab.addEventListener("click", function () {
      document.querySelectorAll(".admin-tab").forEach(function (t) {
        t.classList.remove("active");
      });
      document.querySelectorAll(".admin-tab-panel").forEach(function (panel) {
        panel.hidden = true;
      });
      tab.classList.add("active");
      document.getElementById("tab-" + tab.dataset.tab).hidden = false;
      if (tab.dataset.tab === "messages") loadMessages();
    });
  });

  // ---- Events ----
  var eventForm = document.getElementById("event-form");
  var eventError = document.getElementById("event-error");
  var eventsAdminList = document.getElementById("events-admin-list");
  var eventsAdminEmpty = document.getElementById("events-admin-empty");

  function loadEvents() {
    client
      .from("events")
      .select("*")
      .order("event_date", { ascending: true })
      .then(function (result) {
        eventsAdminList.innerHTML = "";
        var rows = result.data || [];
        eventsAdminEmpty.hidden = rows.length > 0;

        rows.forEach(function (eventRow) {
          var item = document.createElement("div");
          item.className = "admin-list-item";

          var info = document.createElement("div");
          var title = document.createElement("strong");
          title.textContent = eventRow.title;
          var meta = document.createElement("div");
          var metaBits = [eventRow.event_date];
          if (eventRow.event_time) metaBits.push(eventRow.event_time);
          if (eventRow.location) metaBits.push(eventRow.location);
          meta.textContent = metaBits.join(" · ");
          info.appendChild(title);
          info.appendChild(meta);

          var del = document.createElement("button");
          del.type = "button";
          del.className = "btn btn-outline-dark admin-delete";
          del.textContent = "Delete";
          del.addEventListener("click", function () {
            if (!window.confirm('Delete "' + eventRow.title + '"?')) return;
            client
              .from("events")
              .delete()
              .eq("id", eventRow.id)
              .then(function () {
                loadEvents();
              });
          });

          item.appendChild(info);
          item.appendChild(del);
          eventsAdminList.appendChild(item);
        });
      });
  }

  eventForm.addEventListener("submit", function (submitEvent) {
    submitEvent.preventDefault();
    eventError.hidden = true;

    var title = document.getElementById("event-title").value.trim();
    var eventDate = document.getElementById("event-date").value;
    var eventTime = document.getElementById("event-time").value.trim();
    var location = document.getElementById("event-location").value.trim();
    var description = document.getElementById("event-description").value.trim();

    client
      .from("events")
      .insert({
        title: title,
        event_date: eventDate,
        event_time: eventTime || null,
        location: location || null,
        description: description || null,
      })
      .then(function (result) {
        if (result.error) {
          eventError.textContent = result.error.message;
          eventError.hidden = false;
          return;
        }
        eventForm.reset();
        loadEvents();
      });
  });

  // ---- Gallery ----
  var photoForm = document.getElementById("photo-form");
  var photoError = document.getElementById("photo-error");
  var galleryAdminList = document.getElementById("gallery-admin-list");
  var galleryAdminEmpty = document.getElementById("gallery-admin-empty");

  function loadPhotos() {
    client
      .from("gallery_photos")
      .select("*")
      .order("created_at", { ascending: true })
      .then(function (result) {
        galleryAdminList.innerHTML = "";
        var rows = result.data || [];
        galleryAdminEmpty.hidden = rows.length > 0;

        rows.forEach(function (photo) {
          var item = document.createElement("div");
          item.className = "admin-list-item admin-list-item-photo";

          var thumb = document.createElement("img");
          thumb.src = window.SUPABASE_URL + "/storage/v1/object/public/gallery/" + photo.image_path;
          thumb.alt = photo.caption || "";

          var caption = document.createElement("span");
          caption.textContent = photo.caption;

          var del = document.createElement("button");
          del.type = "button";
          del.className = "btn btn-outline-dark admin-delete";
          del.textContent = "Delete";
          del.addEventListener("click", function () {
            if (!window.confirm('Delete "' + photo.caption + '"?')) return;
            client.storage
              .from("gallery")
              .remove([photo.image_path])
              .then(function () {
                return client.from("gallery_photos").delete().eq("id", photo.id);
              })
              .then(function () {
                loadPhotos();
              });
          });

          item.appendChild(thumb);
          item.appendChild(caption);
          item.appendChild(del);
          galleryAdminList.appendChild(item);
        });
      });
  }

  photoForm.addEventListener("submit", function (submitEvent) {
    submitEvent.preventDefault();
    photoError.hidden = true;

    var fileInput = document.getElementById("photo-file");
    var caption = document.getElementById("photo-caption").value.trim();
    var file = fileInput.files[0];
    if (!file) return;

    var safeName = file.name.replace(/[^a-zA-Z0-9.\-_]/g, "-");
    var path = Date.now() + "-" + safeName;

    client.storage
      .from("gallery")
      .upload(path, file)
      .then(function (uploadResult) {
        if (uploadResult.error) throw uploadResult.error;
        return client.from("gallery_photos").insert({ caption: caption, image_path: path });
      })
      .then(function (insertResult) {
        if (insertResult && insertResult.error) throw insertResult.error;
        photoForm.reset();
        loadPhotos();
      })
      .catch(function (error) {
        photoError.textContent = error.message || "Upload failed.";
        photoError.hidden = false;
      });
  });

  // ---- Executives ----
  var execForm = document.getElementById("exec-form");
  var execError = document.getElementById("exec-error");
  var execList = document.getElementById("exec-admin-list");
  var execEmpty = document.getElementById("exec-admin-empty");
  var execTitle = document.getElementById("exec-form-title");
  var execSubmit = document.getElementById("exec-submit");
  var execCancel = document.getElementById("exec-cancel");
  var editing = null; // the executive row being edited, or null when adding

  function photoUrl(path) {
    return window.SUPABASE_URL + "/storage/v1/object/public/gallery/" + path;
  }

  function resetExecForm() {
    editing = null;
    execForm.reset();
    document.getElementById("exec-order").value = 100;
    execTitle.textContent = "Add an Executive";
    execSubmit.textContent = "Add Executive";
    execCancel.hidden = true;
    execError.hidden = true;
  }

  function startEdit(row) {
    editing = row;
    document.getElementById("exec-name").value = row.name || "";
    document.getElementById("exec-role").value = row.role || "";
    document.getElementById("exec-category").value = row.category || "officer";
    document.getElementById("exec-bio").value = row.bio || "";
    document.getElementById("exec-order").value = row.sort_order == null ? 100 : row.sort_order;
    document.getElementById("exec-photo").value = "";
    execTitle.textContent = "Edit " + row.name + (row.photo_path ? " (leave photo empty to keep it)" : "");
    execSubmit.textContent = "Save Changes";
    execCancel.hidden = false;
    execForm.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  function loadExecs() {
    client
      .from("executives")
      .select("*")
      .order("category", { ascending: true })
      .order("sort_order", { ascending: true })
      .then(function (result) {
        execList.innerHTML = "";
        if (result.error) {
          execEmpty.textContent =
            "Executives are not set up yet. Run supabase/executives.sql once in the Supabase SQL Editor.";
          execEmpty.hidden = false;
          return;
        }
        var rows = result.data || [];
        execEmpty.textContent = "No executives yet.";
        execEmpty.hidden = rows.length > 0;

        rows.forEach(function (row) {
          var item = document.createElement("div");
          item.className = "admin-list-item admin-list-item-photo";

          var thumb = document.createElement("img");
          if (row.photo_path) {
            thumb.src = photoUrl(row.photo_path);
            thumb.alt = row.name;
          } else {
            thumb.alt = "";
            thumb.style.visibility = "hidden";
          }

          var info = document.createElement("span");
          var strong = document.createElement("strong");
          strong.textContent = row.name;
          var meta = document.createElement("div");
          meta.style.fontWeight = "400";
          meta.textContent = row.role + (row.category === "clergy" ? " · Clergy" : "");
          info.appendChild(strong);
          info.appendChild(meta);

          var edit = document.createElement("button");
          edit.type = "button";
          edit.className = "btn btn-outline-dark admin-delete";
          edit.textContent = "Edit";
          edit.addEventListener("click", function () { startEdit(row); });

          var del = document.createElement("button");
          del.type = "button";
          del.className = "btn btn-outline-dark admin-delete";
          del.textContent = "Delete";
          del.addEventListener("click", function () {
            if (!window.confirm('Remove "' + row.name + '" from the Executives page?')) return;
            var removePhoto = row.photo_path
              ? client.storage.from("gallery").remove([row.photo_path])
              : Promise.resolve();
            removePhoto
              .then(function () { return client.from("executives").delete().eq("id", row.id); })
              .then(function () {
                if (editing && editing.id === row.id) resetExecForm();
                loadExecs();
              });
          });

          item.appendChild(thumb);
          item.appendChild(info);
          item.appendChild(edit);
          item.appendChild(del);
          execList.appendChild(item);
        });
      });
  }

  execCancel.addEventListener("click", resetExecForm);

  execForm.addEventListener("submit", function (submitEvent) {
    submitEvent.preventDefault();
    execError.hidden = true;
    execSubmit.disabled = true;

    var fields = {
      name: document.getElementById("exec-name").value.trim(),
      role: document.getElementById("exec-role").value.trim(),
      category: document.getElementById("exec-category").value,
      bio: document.getElementById("exec-bio").value.trim() || null,
      sort_order: parseInt(document.getElementById("exec-order").value, 10) || 0,
    };
    var file = document.getElementById("exec-photo").files[0];
    var oldPath = editing && editing.photo_path;

    var upload = Promise.resolve(null);
    if (file) {
      var safeName = file.name.replace(/[^a-zA-Z0-9.\-_]/g, "-");
      var path = "executives/" + Date.now() + "-" + safeName;
      upload = client.storage.from("gallery").upload(path, file).then(function (res) {
        if (res.error) throw res.error;
        return path;
      });
    }

    upload
      .then(function (newPath) {
        if (newPath) fields.photo_path = newPath;
        var query = editing
          ? client.from("executives").update(fields).eq("id", editing.id)
          : client.from("executives").insert(fields);
        return query;
      })
      .then(function (res) {
        if (res.error) throw res.error;
        // Replaced photo: clean up the old file (best effort).
        if (file && oldPath) client.storage.from("gallery").remove([oldPath]);
        resetExecForm();
        loadExecs();
      })
      .catch(function (error) {
        execError.textContent = error.message || "Could not save.";
        execError.hidden = false;
      })
      .then(function () {
        execSubmit.disabled = false;
      });
  });

  var SETUP_HINT = "This isn't set up yet. Run supabase/pages.sql once in the Supabase SQL Editor.";
  function isMissingTable(error) {
    return error && (error.code === "PGRST205" || error.code === "42P01");
  }

  // ---- Simple lists (Ministries, Parish Staff) ----
  // One add/edit form plus a list with Edit/Delete per row, driven by the
  // ids "<prefix>-form", "<prefix>-<field>", "<prefix>-admin-list", ...
  function makeListManager(cfg) {
    var $ = function (id) { return document.getElementById(cfg.prefix + "-" + id); };
    var form = $("form"), errorEl = $("error"), list = $("admin-list"), empty = $("admin-empty");
    var titleEl = $("form-title"), submit = $("submit"), cancel = $("cancel");
    var editing = null;

    function reset() {
      editing = null;
      form.reset();
      $("order").value = 100;
      titleEl.textContent = "Add " + cfg.noun;
      submit.textContent = "Add";
      cancel.hidden = true;
      errorEl.hidden = true;
    }
    function startEdit(row) {
      editing = row;
      cfg.fields.forEach(function (f) { $(f).value = row[f] || ""; });
      $("order").value = row.sort_order == null ? 100 : row.sort_order;
      titleEl.textContent = "Edit " + row[cfg.fields[0]];
      submit.textContent = "Save Changes";
      cancel.hidden = false;
      form.scrollIntoView({ behavior: "smooth", block: "center" });
    }
    function load() {
      client.from(cfg.table).select("*")
        .order("sort_order", { ascending: true })
        .order("created_at", { ascending: true })
        .then(function (result) {
          list.innerHTML = "";
          if (result.error) {
            empty.textContent = isMissingTable(result.error) ? SETUP_HINT : result.error.message;
            empty.hidden = false;
            return;
          }
          var rows = result.data || [];
          empty.textContent = "Nothing here yet.";
          empty.hidden = rows.length > 0;
          rows.forEach(function (row) {
            var item = document.createElement("div");
            item.className = "admin-list-item";
            var info = document.createElement("div");
            info.style.flex = "1";
            var strong = document.createElement("strong");
            strong.textContent = row[cfg.fields[0]];
            var meta = document.createElement("div");
            meta.textContent = cfg.meta(row);
            info.appendChild(strong);
            info.appendChild(meta);

            var edit = document.createElement("button");
            edit.type = "button";
            edit.className = "btn btn-outline-dark admin-delete";
            edit.textContent = "Edit";
            edit.addEventListener("click", function () { startEdit(row); });

            var del = document.createElement("button");
            del.type = "button";
            del.className = "btn btn-outline-dark admin-delete";
            del.textContent = "Delete";
            del.addEventListener("click", function () {
              if (!window.confirm('Remove "' + row[cfg.fields[0]] + '" from the site?')) return;
              client.from(cfg.table).delete().eq("id", row.id).then(function () {
                if (editing && editing.id === row.id) reset();
                load();
              });
            });

            item.appendChild(info);
            item.appendChild(edit);
            item.appendChild(del);
            list.appendChild(item);
          });
        });
    }
    cancel.addEventListener("click", reset);
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      errorEl.hidden = true;
      submit.disabled = true;
      var fields = { sort_order: parseInt($("order").value, 10) || 0 };
      cfg.fields.forEach(function (f) { fields[f] = $(f).value.trim() || null; });
      var query = editing
        ? client.from(cfg.table).update(fields).eq("id", editing.id)
        : client.from(cfg.table).insert(fields);
      query.then(function (res) {
        submit.disabled = false;
        if (res.error) {
          errorEl.textContent = isMissingTable(res.error) ? SETUP_HINT : res.error.message;
          errorEl.hidden = false;
          return;
        }
        reset();
        load();
      });
    });
    return { load: load };
  }

  var ministriesManager = makeListManager({
    prefix: "min", table: "ministries", noun: "a Ministry",
    fields: ["name", "description"],
    meta: function (r) {
      var d = r.description || "";
      return d.length > 90 ? d.slice(0, 90) + "…" : d;
    },
  });
  var staffManager = makeListManager({
    prefix: "staff", table: "parish_staff", noun: "a Staff Member",
    fields: ["name", "role", "contact"],
    meta: function (r) { return r.role + (r.contact ? " · " + r.contact : ""); },
  });

  // ---- Page text & photos ----
  // The editable items are read from the live page itself (elements marked
  // data-content / data-content-href), so the boxes here always match the
  // page, and each starts with the page's original wording.
  function textOf(el, keepLines) {
    var clone = el.cloneNode(true);
    clone.querySelectorAll("br").forEach(function (br) { br.replaceWith("\n"); });
    var lines = clone.textContent.split("\n").map(function (l) { return l.replace(/\s+/g, " ").trim(); });
    return keepLines ? lines.filter(Boolean).join("\n") : lines.join(" ").replace(/\s+/g, " ").trim();
  }
  function readFields(doc) {
    var fields = [];
    doc.querySelectorAll("[data-content], [data-content-href]").forEach(function (el) {
      var isHref = el.hasAttribute("data-content-href");
      var type = isHref ? "href" : el.getAttribute("data-type") || "text";
      var original;
      if (isHref) original = (el.getAttribute("href") || "").replace(/^(tel:|mailto:)/, "");
      else if (type === "image") original = el.getAttribute("src") || "";
      else if (type === "lines") {
        original = Array.prototype.map.call(el.children, function (c) { return textOf(c); }).filter(Boolean).join("\n");
      } else if (type === "milestones") {
        original = JSON.stringify(Array.prototype.map.call(el.querySelectorAll(".timeline-item"), function (item) {
          var part = function (sel) { var n = item.querySelector(sel); return n ? textOf(n) : ""; };
          return { when: part(".yr"), title: part("h4"), text: part("p") };
        }));
      } else original = textOf(el, type === "long");
      var label = el.getAttribute("data-label") || "";
      var cut = label.indexOf(": ");
      fields.push({
        key: el.getAttribute(isHref ? "data-content-href" : "data-content"),
        type: type,
        hrefType: el.getAttribute("data-href-type"),
        group: cut > 0 ? label.slice(0, cut) : "Page",
        label: cut > 0 ? label.slice(cut + 2) : label,
        original: original,
      });
    });
    return fields;
  }
  // ---- Milestones list editor ----
  function normalizeMilestones(value, fallback) {
    var list;
    try { list = JSON.parse(value); } catch (e) { list = null; }
    if (!Array.isArray(list)) list = JSON.parse(fallback);
    return JSON.stringify(list.map(function (m) {
      return { when: m.when || "", title: m.title || "", text: m.text || "" };
    }));
  }
  function milestoneEditor(list, store) {
    var box = document.createElement("div");
    box.className = "ms-editor";
    function sync() {
      store.value = JSON.stringify(list.map(function (m) {
        return { when: m.when.trim(), title: m.title.trim(), text: m.text.trim() };
      }).filter(function (m) { return m.when || m.title || m.text; }));
    }
    function render() {
      box.innerHTML = "";
      list.forEach(function (m, i) {
        var card = document.createElement("div");
        card.className = "ms-item";
        var top = document.createElement("div");
        top.className = "ms-item-head";
        var num = document.createElement("strong");
        num.textContent = "Milestone " + (i + 1);
        top.appendChild(num);
        [["↑", "Move up", i > 0, function () { list.splice(i - 1, 0, list.splice(i, 1)[0]); }],
         ["↓", "Move down", i < list.length - 1, function () { list.splice(i + 1, 0, list.splice(i, 1)[0]); }],
         ["Remove", "Remove this milestone", true, function () {
           if (!window.confirm('Remove "' + (m.title || "this milestone") + '"? (Nothing changes on the site until you press Save changes.)')) return false;
           list.splice(i, 1);
         }]].forEach(function (b) {
          var btn = document.createElement("button");
          btn.type = "button";
          btn.className = "ms-btn";
          btn.textContent = b[0];
          btn.setAttribute("aria-label", b[1] + " (milestone " + (i + 1) + ")");
          btn.disabled = !b[2];
          btn.addEventListener("click", function () {
            if (b[3]() === false) return;
            sync();
            render();
          });
          top.appendChild(btn);
        });
        card.appendChild(top);
        [["when", "When (e.g. March 2006)", "input"], ["title", "Title", "input"], ["text", "Description", "textarea"]].forEach(function (f) {
          var lab = document.createElement("label");
          lab.textContent = f[1];
          var el = document.createElement(f[2]);
          if (f[2] === "textarea") el.rows = 3;
          else el.type = "text";
          el.value = m[f[0]];
          el.addEventListener("input", function () { m[f[0]] = el.value; sync(); });
          lab.appendChild(el);
          card.appendChild(lab);
        });
        box.appendChild(card);
      });
      var add = document.createElement("button");
      add.type = "button";
      add.className = "btn btn-outline-dark ms-add";
      add.textContent = "+ Add a milestone";
      add.addEventListener("click", function () {
        list.push({ when: "", title: "", text: "" });
        sync();
        render();
        var inputs = box.querySelectorAll(".ms-item:last-of-type input");
        if (inputs[0]) inputs[0].focus();
      });
      box.appendChild(add);
    }
    render();
    return box;
  }

  function imgSrc(value) {
    return /^(https?:|images\/|\/)/.test(value) ? value : window.SUPABASE_URL + "/storage/v1/object/public/gallery/" + value;
  }

  function buildPageEditor(container, message) {
    var page = container.getAttribute("data-page");
    container.innerHTML = '<p class="admin-empty">Loading…</p>';
    Promise.all([
      fetch(page, { cache: "no-store" }).then(function (r) { return r.text(); }),
      client.from("site_content").select("key,value"),
    ]).then(function (results) {
      var doc = new DOMParser().parseFromString(results[0], "text/html");
      var fields = readFields(doc);
      var dbRes = results[1];
      container.innerHTML = "";
      if (dbRes.error) {
        container.innerHTML = '<p class="admin-error"></p>';
        container.firstChild.textContent = isMissingTable(dbRes.error) ? SETUP_HINT : dbRes.error.message;
        return;
      }
      var saved = {};
      (dbRes.data || []).forEach(function (r) { saved[r.key] = r.value; });

      var form = document.createElement("form");
      form.className = "admin-form page-form";
      var inputs = [];
      var currentGroup = null, fieldset = null;

      fields.forEach(function (f) {
        if (f.group !== currentGroup) {
          currentGroup = f.group;
          fieldset = document.createElement("fieldset");
          fieldset.className = "page-group";
          var legend = document.createElement("legend");
          legend.textContent = f.group;
          fieldset.appendChild(legend);
          form.appendChild(fieldset);
        }
        var hasSaved = Object.prototype.hasOwnProperty.call(saved, f.key);
        var current = hasSaved ? saved[f.key] : f.original;
        if (f.type === "milestones") current = normalizeMilestones(current, f.original);

        var wrap = document.createElement("div");
        wrap.className = "page-field";
        var head = document.createElement("div");
        head.className = "page-field-head";
        var lab = document.createElement("label");
        lab.textContent = f.label;
        lab.htmlFor = "pf-" + f.key;
        head.appendChild(lab);
        if (hasSaved) {
          var badge = document.createElement("span");
          badge.className = "page-badge";
          badge.textContent = "Edited";
          var resetBtn = document.createElement("button");
          resetBtn.type = "button";
          resetBtn.className = "page-reset";
          resetBtn.textContent = "Reset";
          resetBtn.addEventListener("click", function () {
            if (!window.confirm('Put "' + f.label + '" back to the original?')) return;
            client.from("site_content").delete().eq("key", f.key).then(function () {
              buildPageEditor(container);
            });
          });
          head.appendChild(badge);
          head.appendChild(resetBtn);
        }
        wrap.appendChild(head);

        var input;
        if (f.type === "image") {
          var preview = document.createElement("img");
          preview.className = "page-image-preview";
          preview.alt = "";
          preview.src = imgSrc(current);
          preview.addEventListener("error", function () {
            preview.replaceWith(Object.assign(document.createElement("p"), { className: "admin-empty", textContent: "No photo yet." }));
          });
          wrap.appendChild(preview);
          input = document.createElement("input");
          input.type = "file";
          input.accept = "image/*";
        } else if (f.type === "milestones") {
          // The list editor keeps this hidden box filled with the list as
          // JSON; saving compares and stores it like any other text.
          input = document.createElement("textarea");
          input.hidden = true;
          input.value = current;
          wrap.appendChild(milestoneEditor(JSON.parse(current), input));
        } else if (f.type === "long" || f.type === "lines") {
          input = document.createElement("textarea");
          input.rows = Math.min(8, Math.max(3, current.split("\n").length + 1));
          input.value = current;
        } else {
          input = document.createElement("input");
          input.type = f.hrefType === "email" ? "email" : "text";
          input.value = current;
        }
        input.id = "pf-" + f.key;
        wrap.appendChild(input);
        fieldset.appendChild(wrap);
        inputs.push({ field: f, input: input, current: current });
      });

      var save = document.createElement("button");
      save.type = "submit";
      save.className = "btn btn-primary";
      save.textContent = "Save changes";
      var status = document.createElement("p");
      status.className = "admin-note";
      status.setAttribute("role", "status");
      if (typeof message === "string") status.textContent = message;
      form.appendChild(save);
      form.appendChild(status);
      container.appendChild(form);

      form.addEventListener("submit", function (e) {
        e.preventDefault();
        save.disabled = true;
        status.textContent = "Saving…";
        var jobs = inputs.map(function (item) {
          var f = item.field;
          if (f.type === "image") {
            var file = item.input.files[0];
            if (!file) return Promise.resolve(null);
            var path = "site/" + Date.now() + "-" + file.name.replace(/[^a-zA-Z0-9.\-_]/g, "-");
            return client.storage.from("gallery").upload(path, file).then(function (res) {
              if (res.error) throw res.error;
              return { key: f.key, value: path };
            });
          }
          var value = item.input.value.trim();
          if (value === item.current.trim()) return Promise.resolve(null);
          return Promise.resolve({ key: f.key, value: value });
        });
        Promise.all(jobs)
          .then(function (rows) {
            rows = rows.filter(Boolean).map(function (r) {
              r.updated_at = new Date().toISOString();
              return r;
            });
            if (!rows.length) return 0;
            return client.from("site_content").upsert(rows).then(function (res) {
              if (res.error) throw res.error;
              return rows.length;
            });
          })
          .then(function (count) {
            save.disabled = false;
            if (!count) {
              status.textContent = "Nothing changed.";
              return;
            }
            buildPageEditor(
              container,
              "Saved " + count + (count === 1 ? " change" : " changes") + ". Refresh the page on the site to see it."
            );
          })
          .catch(function (err) {
            save.disabled = false;
            status.textContent = "";
            var msg = isMissingTable(err) ? SETUP_HINT : err.message || "Could not save.";
            window.alert(msg);
          });
      });
    }).catch(function () {
      container.innerHTML = '<p class="admin-error">Could not load this page’s content. Check your connection and refresh.</p>';
    });
  }

  // ---- Messages (Contact page form) ----
  var messagesList = document.getElementById("messages-list");
  var messagesEmpty = document.getElementById("messages-empty");
  var messagesCount = document.getElementById("messages-count");
  var MESSAGES_HINT = "Messages aren't set up yet. Run supabase/messages.sql once in the Supabase SQL Editor.";

  function formatWhen(iso) {
    var d = new Date(iso);
    return d.toLocaleString("en-US", { weekday: "short", month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" });
  }

  function loadMessages() {
    client.from("messages").select("*").order("created_at", { ascending: false }).then(function (result) {
      messagesList.innerHTML = "";
      if (result.error) {
        messagesEmpty.textContent = isMissingTable(result.error) ? MESSAGES_HINT : result.error.message;
        messagesEmpty.hidden = false;
        messagesCount.hidden = true;
        return;
      }
      var rows = result.data || [];
      messagesEmpty.textContent = "No messages yet.";
      messagesEmpty.hidden = rows.length > 0;
      var unread = rows.filter(function (r) { return !r.is_read; }).length;
      messagesCount.textContent = unread;
      messagesCount.hidden = unread === 0;

      rows.forEach(function (row) {
        var item = document.createElement("article");
        item.className = "message-item" + (row.is_read ? "" : " is-unread");

        var head = document.createElement("div");
        head.className = "message-item-head";
        var who = document.createElement("strong");
        who.textContent = row.name;
        var when = document.createElement("span");
        when.className = "message-when";
        when.textContent = formatWhen(row.created_at);
        head.appendChild(who);
        if (!row.is_read) {
          var badge = document.createElement("span");
          badge.className = "page-badge";
          badge.textContent = "New";
          head.appendChild(badge);
        }
        head.appendChild(when);
        item.appendChild(head);

        var meta = document.createElement("div");
        meta.className = "message-meta";
        if (row.topic) {
          var topic = document.createElement("span");
          topic.className = "message-topic";
          topic.textContent = row.topic;
          meta.appendChild(topic);
        }
        if (row.email) {
          var mail = document.createElement("a");
          mail.href = "mailto:" + row.email;
          mail.textContent = row.email;
          meta.appendChild(mail);
        }
        if (row.phone) {
          var tel = document.createElement("a");
          tel.href = "tel:" + row.phone.replace(/[^\d+]/g, "");
          tel.textContent = row.phone;
          meta.appendChild(tel);
        }
        item.appendChild(meta);

        var body = document.createElement("p");
        body.className = "message-body";
        body.textContent = row.message;
        item.appendChild(body);

        var actions = document.createElement("div");
        actions.className = "message-actions-row";
        if (row.email) {
          var subject = "Re: " + (row.topic || "Your message to the Ghanaian Catholic Community");
          var replyBody = "Dear " + row.name.split(" ")[0] + ",\n\n\n\n---\nYou wrote:\n" + row.message;

          // Main Reply: opens a Gmail reply in a new tab (the church mailbox
          // is Gmail). A mailto: link does nothing on a computer without an
          // email app set up, which is the usual case for web-mail users.
          var reply = document.createElement("a");
          reply.className = "btn btn-primary admin-delete";
          // authuser picks the Google account to send from: the one signed
          // in to this admin page, if it is a Gmail address, so a reply
          // doesn't go out from someone's personal Gmail by accident.
          var adminEmail = (userEmailEl.textContent || "").trim();
          var asAccount = /@(gmail|googlemail)\.com$/i.test(adminEmail) ? "&authuser=" + encodeURIComponent(adminEmail) : "";
          reply.href = "https://mail.google.com/mail/?view=cm&fs=1" + asAccount +
            "&to=" + encodeURIComponent(row.email) +
            "&su=" + encodeURIComponent(subject) +
            "&body=" + encodeURIComponent(replyBody);
          reply.target = "_blank";
          reply.rel = "noopener";
          reply.textContent = "Reply in Gmail";
          actions.appendChild(reply);

          // Backup for computers that do have an email app.
          var replyApp = document.createElement("a");
          replyApp.className = "btn btn-outline-dark admin-delete";
          replyApp.href = "mailto:" + row.email +
            "?subject=" + encodeURIComponent(subject) +
            "&body=" + encodeURIComponent(replyBody);
          replyApp.textContent = "Email app";
          actions.appendChild(replyApp);

          // Last resort: copy the address to paste anywhere.
          var copy = document.createElement("button");
          copy.type = "button";
          copy.className = "btn btn-outline-dark admin-delete";
          copy.textContent = "Copy address";
          copy.addEventListener("click", function () {
            var done = function () {
              copy.textContent = "Copied ✓";
              setTimeout(function () { copy.textContent = "Copy address"; }, 2000);
            };
            if (navigator.clipboard && navigator.clipboard.writeText) {
              navigator.clipboard.writeText(row.email).then(done, function () { window.prompt("Copy this address:", row.email); });
            } else {
              window.prompt("Copy this address:", row.email);
            }
          });
          actions.appendChild(copy);
        }
        var toggle = document.createElement("button");
        toggle.type = "button";
        toggle.className = "btn btn-outline-dark admin-delete";
        toggle.textContent = row.is_read ? "Mark as unread" : "Mark as read";
        toggle.addEventListener("click", function () {
          client.from("messages").update({ is_read: !row.is_read }).eq("id", row.id).then(loadMessages);
        });
        var del = document.createElement("button");
        del.type = "button";
        del.className = "btn btn-outline-dark admin-delete";
        del.textContent = "Delete";
        del.addEventListener("click", function () {
          if (!window.confirm("Delete the message from " + row.name + "? This can't be undone.")) return;
          client.from("messages").delete().eq("id", row.id).then(loadMessages);
        });
        actions.appendChild(toggle);
        actions.appendChild(del);
        item.appendChild(actions);
        messagesList.appendChild(item);
      });
    });
  }
  document.getElementById("messages-refresh").addEventListener("click", loadMessages);
});
