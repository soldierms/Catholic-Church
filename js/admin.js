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
});
