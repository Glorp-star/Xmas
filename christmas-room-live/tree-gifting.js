(() => {
  const trees = {
    rayan: "Rayan",
    perla: "Perla"
  };
  const decorations = [
    { id: "candy-cane", label: "Candy cane", icon: "🍭" },
    { id: "stockings", label: "Stockings", icon: "🧦" },
    { id: "sweet", label: "Sweet", icon: "🍬" },
    { id: "cookies", label: "Cookies", icon: "🍪" },
    { id: "mitten", label: "Mitten", icon: "🧤" },
    { id: "snowglobe", label: "Snow globe", icon: "🔮" },
    { id: "snowman", label: "Snowman", icon: "☃️" },
    { id: "gift", label: "Present", icon: "🎁" },
    { id: "wreath", label: "Wreath", icon: "🎀" },
    { id: "bell", label: "Bell", icon: "🔔" },
    { id: "sock", label: "Christmas stocking", icon: "🧦" },
    { id: "bauble", label: "Bauble", icon: "🔴" },
    { id: "ornament", label: "Ornament", icon: "🪩" },
    { id: "holly", label: "Holly", icon: "🌿" },
    { id: "cupcake", label: "Cupcake", icon: "🧁" },
    { id: "snowflake", label: "Snowflake", icon: "❄️" },
    { id: "snowman-cookie", label: "Snowman cookie", icon: "⛄" },
    { id: "gingerbread", label: "Gingerbread", icon: "🍪" },
    { id: "reindeer", label: "Reindeer", icon: "🦌" },
    { id: "star", label: "Star", icon: "⭐" },
    { id: "tree", label: "Mini tree", icon: "🎄" },
    { id: "heart", label: "Heart", icon: "❤️" },
    { id: "cocoa", label: "Hot cocoa", icon: "☕" },
    { id: "santa", label: "Santa", icon: "🎅" }
  ];
  const spots = [
    [50, 20], [35, 32], [64, 34], [27, 46], [48, 43], [71, 47],
    [40, 56], [58, 60], [31, 69], [68, 71], [50, 75], [79, 58],
    [22, 57], [43, 27], [60, 25], [76, 39], [35, 77], [65, 81]
  ];
  const $ = selector => document.querySelector(selector);
  const hotspot = $("#tree-hotspot");
  const decorationLayer = $("#tree-decoration-layer");
  const dialog = $("#tree-dialog");
  const content = $("#tree-dialog-content");
  const closeButton = $("#tree-dialog-close");
  const noteDialog = $("#tree-note-dialog");
  const noteClose = $("#tree-note-close");
  const noteIcon = $("#tree-note-icon");
  const noteTitle = $("#tree-note-title");
  const noteSender = $("#tree-note-sender");
  const noteMessage = $("#tree-note-message");

  let step = "choose";
  let selectedTree = "";
  let selectedDecoration = null;
  let selectedStyle = "standard";
  let posts = [];
  let allPosts = [];
  let allPostsLoaded = false;
  let saving = false;

  function make(tag, className, text) {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (text !== undefined) element.textContent = text;
    return element;
  }

  function makeButton(className, text, action, label) {
    const button = make("button", className, text);
    button.type = "button";
    if (label) button.setAttribute("aria-label", label);
    button.addEventListener("click", action);
    return button;
  }

  function startDialog() {
    step = "choose";
    selectedTree = "";
    selectedDecoration = null;
    selectedStyle = "standard";
    dialog.showModal();
    render();
  }

  function makeHead(title, description, backAction, progress) {
    const header = make("header", "tree-flow-head");
    if (backAction) header.append(makeButton("tree-back", "← Back", backAction));
    if (progress) {
      const stepLabel = make("p", "tree-flow-step", progress);
      header.append(stepLabel);
    }
    header.append(make("h1", "tree-flow-title", title));
    if (description) header.append(make("p", "tree-flow-description", description));
    return header;
  }

  function render() {
    content.replaceChildren();
    if (step === "choose") renderTreeChoices();
    else if (step === "tree") renderTree();
    else if (step === "decor") renderDecorations();
    else if (step === "message") renderMessageForm();
  }

  function renderTreeChoices() {
    content.append(makeHead("Choose a tree", "Which tree would you like to leave a present on?"));
    const list = make("div", "tree-choice-list");
    for (const [id, name] of Object.entries(trees)) {
      const button = makeButton("tree-recipient", "", () => {
        selectedTree = id;
        posts = allPosts.filter(post => post.tree === id);
        selectedDecoration = null;
        step = "tree";
        render();
        if (!allPostsLoaded) {
          loadAllPosts().then(() => {
            posts = allPosts.filter(post => post.tree === id);
            render();
          }).catch(error => {
            console.error("Could not load presents for the Christmas tree:", error);
            showError(error.message);
          });
        }
      }, `Open ${name}'s Christmas tree`);
      const art = make("span", "tree-recipient-art", "🎄");
      art.setAttribute("aria-hidden", "true");
      const label = make("span", "tree-recipient-label");
      label.append(make("strong", "", `${name}'s Tree`), make("small", "", "Choose this tree"));
      const arrow = make("span", "tree-recipient-arrow", "›");
      arrow.setAttribute("aria-hidden", "true");
      button.append(art, label, arrow);
      list.append(button);
    }
    content.append(list);
  }

  function treeIllustration() {
    const svgNS = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(svgNS, "svg");
    svg.setAttribute("viewBox", "0 0 240 290");
    svg.setAttribute("aria-hidden", "true");
    const shapes = [
      ["ellipse", { cx: "120", cy: "274", rx: "98", ry: "10", class: "tree-stage-shadow" }],
      ["rect", { x: "105", y: "230", width: "30", height: "49", rx: "3", class: "tree-stage-trunk" }],
      ["path", { d: "M120 15 91 61h17L77 98h20L62 137h24L43 181h36L61 205h118l-18-24h36l-43-44h24l-35-39h20l-31-37h17z", class: "tree-stage-leaf-dark" }],
      ["path", { d: "M120 41 98 76h15L88 108h17l-26 35h25l-31 34h94l-31-34h25l-26-35h17l-25-32h15z", class: "tree-stage-leaf-mid" }],
      ["path", { d: "M120 60 105 88h13l-21 29h17l-22 28h56l-22-28h17l-21-29h13z", class: "tree-stage-leaf-light" }],
      ["path", { d: "M120 15 124 25l11 1-8 7 2 11-9-6-9 6 2-11-8-7 11-1z", class: "tree-stage-star" }],
      ["path", { d: "M79 119c26 20 56 24 83 0M63 157c36 22 78 24 114 0M53 190c44 21 91 21 134 0", class: "tree-stage-garland" }],
      ["circle", { cx: "92", cy: "112", r: "4", class: "tree-stage-bulb" }],
      ["circle", { cx: "148", cy: "112", r: "4", class: "tree-stage-bulb" }],
      ["circle", { cx: "111", cy: "153", r: "4", class: "tree-stage-bulb" }],
      ["circle", { cx: "166", cy: "152", r: "4", class: "tree-stage-bulb" }],
      ["circle", { cx: "82", cy: "187", r: "4", class: "tree-stage-bulb" }],
      ["circle", { cx: "143", cy: "189", r: "4", class: "tree-stage-bulb" }]
    ];
    for (const [tag, attributes] of shapes) {
      const shape = document.createElementNS(svgNS, tag);
      for (const [name, value] of Object.entries(attributes)) shape.setAttribute(name, value);
      svg.append(shape);
    }
    return svg;
  }

  function addOrnamentButtons(container, entries, className, bounds) {
    entries.forEach((post, index) => {
      const decoration = decorations.find(item => item.id === post.decoration);
      if (!decoration) return;
      const position = spots[index % spots.length];
      const button = makeButton(
        `${className}${post.style === "highlight" ? " is-highlight" : ""}`,
        decoration.icon,
        () => showPost(post),
        `${decoration.label} from ${post.name}`
      );
      if (bounds) {
        button.style.left = `${bounds.left + bounds.width * position[0] / 100}px`;
        button.style.top = `${bounds.top + bounds.height * position[1] / 100}px`;
      } else {
        button.style.left = `${position[0]}%`;
        button.style.top = `${position[1]}%`;
      }
      container.append(button);
    });
  }

  function renderTreeDecorations() {
    decorationLayer.replaceChildren();
    if (!document.body.classList.contains("home") || document.body.classList.contains("is-christmas")) return;
    const hotspotRect = hotspot.getBoundingClientRect();
    const decorationBounds = {
      left: hotspotRect.left,
      top: hotspotRect.top,
      width: hotspotRect.width,
      height: hotspotRect.height
    };
    if (window.matchMedia("(max-width: 700px)").matches) {
      decorationBounds.top += decorationBounds.height * 0.52;
      decorationBounds.height *= 0.48;
    }
    addOrnamentButtons(decorationLayer, allPosts.slice(0, spots.length), "tree-decoration", decorationBounds);
  }

  function renderTree() {
    const name = trees[selectedTree];
    if (!name) return renderTreeChoices();
    content.append(makeHead(`${name}'s Tree`, "Pick a decoration, write a little note, and leave it here for everyone to see.", () => {
      step = "choose";
      render();
    }));
    const stage = make("div", "tree-stage");
    stage.append(treeIllustration());
    const ornaments = make("div", "tree-stage-ornaments");
    addOrnamentButtons(ornaments, posts.slice(0, spots.length), "tree-stage-ornament");
    stage.append(ornaments);
    content.append(stage);
    const count = posts.length;
    content.append(make("p", "tree-present-count", count === 1 ? "🎁 1 present" : `🎁 ${count} presents`));
    content.append(makeButton("tree-action", "Start decorating", () => {
      selectedDecoration = null;
      step = "decor";
      render();
    }));
    if (count > spots.length) content.append(make("p", "tree-public-note", `${count - spots.length} more presents are on this tree. Open an ornament to read its note.`));
  }

  function renderDecorations() {
    const name = trees[selectedTree];
    content.append(makeHead("Select a decor!", "Pick something festive to hang on the tree.", () => {
      step = "tree";
      render();
    }, "Choose a decoration"));
    const body = make("div", "tree-picker-body");
    const grid = make("div", "tree-decor-grid");
    grid.setAttribute("role", "group");
    grid.setAttribute("aria-label", "Christmas tree decorations");
    for (const item of decorations) {
      const button = makeButton(
        `tree-decor-choice${selectedDecoration?.id === item.id ? " is-selected" : ""}`,
        item.icon,
        () => {
          selectedDecoration = item;
          render();
        },
        item.label
      );
      button.setAttribute("aria-pressed", String(selectedDecoration?.id === item.id));
      button.setAttribute("title", item.label);
      grid.append(button);
    }
    body.append(grid);
    const footer = make("div", "tree-step-footer");
    const progress = make("div", "tree-progress");
    progress.setAttribute("role", "progressbar");
    progress.setAttribute("aria-label", "Decorating progress");
    progress.setAttribute("aria-valuemin", "1");
    progress.setAttribute("aria-valuemax", "2");
    progress.setAttribute("aria-valuenow", "1");
    const fill = make("span");
    fill.style.width = "50%";
    progress.append(fill);
    const actions = make("div", "tree-step-actions");
    actions.append(
      makeButton("tree-round-back", "‹", () => {
        step = "tree";
        render();
      }, "Back to the tree"),
      makeButton("tree-action", "Next", () => {
        if (!selectedDecoration) return;
        step = "message";
        render();
      })
    );
    actions.lastElementChild.disabled = !selectedDecoration;
    footer.append(progress, actions);
    body.append(footer);
    content.append(body);
    content.setAttribute("aria-label", `${name}'s tree decorations`);
  }

  function renderMessageForm() {
    const name = trees[selectedTree];
    content.append(makeHead(`Leave ${name} a message!`, "A little note makes your present extra special.", () => {
      step = "decor";
      render();
    }, "Write your note"));
    const form = make("form", "tree-note-form");
    const preview = make("div", "tree-message-present");
    preview.append(
      make("span", "", selectedDecoration.icon),
      make("strong", "", selectedDecoration.label)
    );

    const nameLabel = make("label", "tree-field", "From");
    const nameInput = make("input");
    nameInput.name = "name";
    nameInput.maxLength = 15;
    nameInput.autocomplete = "nickname";
    nameInput.required = true;
    nameInput.placeholder = "Your nickname";
    nameInput.setAttribute("aria-label", "Your nickname");
    const nameCount = make("span", "tree-field-foot", "0/15");
    nameLabel.append(nameInput, nameCount);

    const messageLabel = make("label", "tree-field", "Your message");
    const messageInput = make("textarea");
    messageInput.name = "message";
    messageInput.minLength = 10;
    messageInput.maxLength = 500;
    messageInput.required = true;
    messageInput.placeholder = "Write a little message here!";
    messageInput.setAttribute("aria-label", "Your message");
    const messageCount = make("span", "tree-field-foot", "At least 10 characters · 0/500");
    messageLabel.append(messageInput, messageCount);

    const websiteTrap = make("label", "tree-honeypot", "Leave this empty");
    const websiteInput = make("input");
    websiteInput.name = "website";
    websiteInput.tabIndex = -1;
    websiteInput.autocomplete = "off";
    websiteInput.setAttribute("aria-hidden", "true");
    websiteTrap.append(websiteInput);

    const styleSection = make("div");
    styleSection.append(make("p", "tree-style-label", "Present style"));
    const styleSwitch = make("div", "tree-style-switch");
    styleSwitch.setAttribute("role", "group");
    styleSwitch.setAttribute("aria-label", "Present style");
    for (const [id, label] of [["standard", "Standard"], ["highlight", "Highlight"]]) {
      const button = makeButton("tree-style-choice", label, () => {
        selectedStyle = id;
        for (const choice of styleSwitch.children) choice.setAttribute("aria-pressed", String(choice.dataset.style === selectedStyle));
      });
      button.dataset.style = id;
      button.setAttribute("aria-pressed", String(selectedStyle === id));
      styleSwitch.append(button);
    }
    styleSection.append(styleSwitch);

    const notice = make("p", "tree-public-note", "This note will be public on the tree. Please don’t include private information.");
    const error = make("p", "tree-error");
    error.setAttribute("role", "status");
    error.setAttribute("aria-live", "polite");
    const footer = make("div", "tree-step-footer");
    const progress = make("div", "tree-progress");
    progress.setAttribute("role", "progressbar");
    progress.setAttribute("aria-label", "Decorating progress");
    progress.setAttribute("aria-valuemin", "1");
    progress.setAttribute("aria-valuemax", "2");
    progress.setAttribute("aria-valuenow", "2");
    const fill = make("span");
    fill.style.width = "100%";
    progress.append(fill);
    const actions = make("div", "tree-step-actions");
    actions.append(
      makeButton("tree-round-back", "‹", () => {
        step = "decor";
        render();
      }, "Back to decorations")
    );
    const submit = make("button", "tree-action", "Add to tree!");
    submit.type = "submit";
    actions.append(submit);
    footer.append(progress, actions);
    nameInput.addEventListener("input", () => { nameCount.textContent = `${nameInput.value.length}/15`; });
    messageInput.addEventListener("input", () => { messageCount.textContent = `${Math.max(0, 10 - messageInput.value.trim().length)} more · ${messageInput.value.length}/500`; });
    form.append(preview, nameLabel, messageLabel, websiteTrap, styleSection, notice, error, footer);
    form.addEventListener("submit", async event => {
      event.preventDefault();
      if (saving) return;
      error.textContent = "";
      saving = true;
      submit.disabled = true;
      submit.textContent = "Adding your present…";
      try {
        const response = await fetch("/api/tree-presents", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            tree: selectedTree,
            decoration: selectedDecoration.id,
            name: nameInput.value.trim(),
            message: messageInput.value.trim(),
            style: selectedStyle,
            website: websiteInput.value
          })
        });
        if (response.status === 404) throw new Error("Adding presents needs the live Christmas room server.");
        if (!response.ok) throw new Error((await response.text()) || "Your present couldn’t be added. Try again.");
        const created = await response.json();
        allPosts.unshift(created);
        posts = allPosts.filter(post => post.tree === selectedTree);
        renderTreeDecorations();
        saving = false;
        step = "tree";
        render();
        $("#tree-dialog-close").focus();
      } catch (requestError) {
        saving = false;
        error.textContent = requestError.message || "Your present couldn’t be added. Try again.";
        submit.disabled = false;
        submit.textContent = "Add to tree!";
      }
    });
    content.append(form);
    content.setAttribute("aria-label", `Leave a message on ${name}'s tree`);
    window.setTimeout(() => nameInput.focus({ preventScroll: true }), 0);
  }

  async function loadAllPosts() {
    let response = await fetch("/api/tree-presents?tree=all", { cache: "no-store" });
    const apiIsMissing = response.status === 404;
    const apiReturnedHtml = response.ok && !response.headers.get("content-type")?.includes("application/json");
    if (apiIsMissing || apiReturnedHtml) response = await fetch("/tree-presents.json", { cache: "no-store" });
    if (!response.ok) throw new Error("The trees’ presents couldn’t load. Please try again.");
    const entries = await response.json();
    if (!Array.isArray(entries)) throw new Error("The tree’s presents came back in an unexpected format.");
    allPosts = entries.filter(entry =>
      entry && Object.hasOwn(trees, entry.tree) &&
      decorations.some(item => item.id === entry.decoration) &&
      typeof entry.name === "string" && typeof entry.message === "string"
    );
    allPostsLoaded = true;
    renderTreeDecorations();
  }

  function showError(message) {
    const error = make("p", "tree-error", message);
    content.append(error);
  }

  function showPost(post) {
    const decoration = decorations.find(item => item.id === post.decoration);
    if (!decoration) return;
    noteIcon.textContent = decoration.icon;
    noteTitle.textContent = `${trees[post.tree] || "Christmas"} tree`;
    noteSender.textContent = `${post.name} left a present`;
    noteMessage.textContent = post.message;
    noteDialog.showModal();
    noteClose.focus();
  }

  hotspot.addEventListener("click", startDialog);
  closeButton.addEventListener("click", () => dialog.close());
  noteClose.addEventListener("click", () => noteDialog.close());
  dialog.addEventListener("click", event => {
    if (event.target === dialog) dialog.close();
  });
  dialog.addEventListener("close", () => {
    saving = false;
    hotspot.focus();
  });
  noteDialog.addEventListener("click", event => {
    if (event.target === noteDialog) noteDialog.close();
  });
  noteDialog.addEventListener("close", () => {
    if (dialog.open) closeButton.focus();
  });

  hotspot.hidden = false;
  loadAllPosts().catch(error => {
    console.error("Could not load Christmas tree presents:", error);
    allPostsLoaded = false;
  });
  window.addEventListener("resize", renderTreeDecorations);
})();
