// Defined once so saving, restoring, and resetting can never drift apart through a typo
const STORAGE_KEY = "lootSplitterState";

// Server settings. STUDENT_ID must be firstnameLastname and is used in BOTH the route and the payload.
const SERVER_URL = "https://goldtop.hopto.org";
const STUDENT_ID = "khoaTran";

// Shared application state. Must exist before restoreState() runs.
// loot is the single source of truth for loot; partySize is the last VALID party size.
let loot = [];
let partySize = 1;

// Validate input, add the item to the array, save it, then update the screen
function addLoot() {
  let name = document.getElementById("lootName").value.trim();
  let valueText = document.getElementById("lootValue").value;
  let quantityText = document.getElementById("lootQuantity").value;
  let value = Number(valueText);
  let quantity = Number(quantityText);
  let message = document.getElementById("message");

  if (name === "") {
    message.innerText = "Loot name cannot be empty.";
    return;
  }
  if (valueText === "" || isNaN(value) || !isFinite(value)) {
    message.innerText = "Loot value must be a valid number.";
    return;
  }
  if (value < 0) {
    message.innerText = "Loot value cannot be negative.";
    return;
  }
  if (quantityText === "" || isNaN(quantity) || quantity % 1 !== 0 || quantity < 1) {
    message.innerText = "Quantity must be a whole number of 1 or more.";
    return;
  }

  message.innerText = "";
  loot.push({ name: name, value: value, quantity: quantity });

  document.getElementById("lootName").value = "";
  document.getElementById("lootValue").value = "";
  document.getElementById("lootQuantity").value = "";

  // Valid mutation: persist first, then render
  saveState();
  updateUI();
}

// Remove the chosen item from the array, save the change, then update the screen
function removeLoot(index) {
  loot.splice(index, 1);
  saveState();
  updateUI();
}

// Runs on every party-size change. Only a valid number becomes saved state;
// an invalid entry is displayed as invalid but never overwrites the last valid value.
function handlePartySizeInput() {
  let partyText = document.getElementById("partySize").value;
  let party = Number(partyText);

  if (partyText !== "" && !isNaN(party) && party % 1 === 0 && party >= 1) {
    partySize = party;
    saveState();
  }
  updateUI();
}

// Writes the current state to localStorage as ONE JSON string under one key. No calculations
function saveState() {
  let state = {
    loot: loot,
    partySize: partySize
  };
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

// Reads, validates, and restores saved state. Runs once at page load, before updateUI().
// Never trusts stored data: anything unusable falls back to defaults instead of crashing.
function restoreState() {
  let validLoot = [];
  let validPartySize = 1;

  try {
    let saved = localStorage.getItem(STORAGE_KEY);

    // Nothing saved yet: keep defaults
    if (saved !== null) {
      let parsed = JSON.parse(saved); // throws if the string is not valid JSON

      // The saved data must be an object that holds a loot array
      if (parsed !== null && typeof parsed === "object" && Array.isArray(parsed.loot)) {

        // Check each item individually so one bad entry doesn't discard the good ones
        for (let i = 0; i < parsed.loot.length; i++) {
          let item = parsed.loot[i];
          if (isValidLootItem(item)) {
            validLoot.push({ name: item.name.trim(), value: item.value, quantity: item.quantity });
          }
        }

        // An invalid saved party size falls back to the default of 1
        if (isValidPartySize(parsed.partySize)) {
          validPartySize = parsed.partySize;
        }
      }
    }
  } catch (error) {
    // Error JSON lands here. Nothing was restored yet, so the defaults stay in place.
  }

  loot = validLoot;
  partySize = validPartySize;

  // Keep the input synchronized with restored state
  document.getElementById("partySize").value = partySize;
}

// Phase 3 validation rules, defined once and shared by restoreState() and loadFromServer()
// so local and external data are held to exactly the same standard.
function isValidLootItem(item) {
  return (
    item !== null &&
    typeof item === "object" &&
    typeof item.name === "string" &&
    item.name.trim() !== "" &&
    typeof item.value === "number" &&
    isFinite(item.value) &&
    item.value >= 0 &&
    typeof item.quantity === "number" &&
    item.quantity % 1 === 0 &&
    item.quantity >= 1
  );
}

function isValidPartySize(size) {
  return typeof size === "number" && isFinite(size) && size % 1 === 0 && size >= 1;
}

// Clears memory and storage, then redraws the default interface.
function resetAll() {
  loot = [];
  partySize = 1;
  document.getElementById("partySize").value = partySize;
  document.getElementById("message").innerText = "";
  localStorage.removeItem(STORAGE_KEY);
  updateUI();
}

// Shows a success or error message. Touches only the message element.
function showSyncMessage(text, isSuccess) {
  let el = document.getElementById("syncMessage");
  el.innerText = text;
  el.className = isSuccess ? "sync-status success" : "sync-status error";
}

// Sends a copy of the state to the server. Changes nothing locally.
function syncToServer() {
  let payload = {
    studentId: STUDENT_ID,
    state: { loot: loot, partySize: partySize }
  };

  fetch(SERVER_URL + "/save/" + STUDENT_ID, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload)
  })
    .then(function (response) {
      if (response.status !== 200 && response.status !== 304) {
        throw new Error("server returned HTTP " + response.status);
      }
      return response.json();
    })
    .then(function (data) {
      if (data.status !== "saved") {
        throw new Error("the server did not confirm the save");
      }
      showSyncMessage("Sync successful: state saved to the server.", true);
    })
    .catch(function (error) {
      showSyncMessage("Sync failed: " + error.message, false);
    });
}

// Fetch - Validate - Assign - Save (local) - updateUI()
function loadFromServer() {
  fetch(SERVER_URL + "/load/" + STUDENT_ID)
    .then(function (response) {
      if (response.status !== 200 && response.status !== 304) {
        throw new Error("server returned HTTP " + response.status);
      }
      return response.json();
    })
    .then(function (data) {
      // Validate (memory is not touched until every check passes)
      if (data === null || typeof data !== "object" || data.studentId !== STUDENT_ID) {
        throw new Error("invalid response");
      }
      if (data.status === "empty") {
        showSyncMessage("No saved data on the server. Current state was not changed.", false);
        return;
      }
      let incoming = data.state;
      if (data.status !== "loaded" || incoming === null || typeof incoming !== "object") {
        throw new Error("invalid response");
      }
      if (!Array.isArray(incoming.loot) || !isValidPartySize(incoming.partySize)) {
        throw new Error("invalid state");
      }
      for (let i = 0; i < incoming.loot.length; i++) {
        if (!isValidLootItem(incoming.loot[i])) {
          throw new Error("invalid loot item");
        }
      }

      // Assign, save (local), render
      loot = incoming.loot;
      partySize = incoming.partySize;
      document.getElementById("partySize").value = partySize;
      saveState();
      updateUI();

      showSyncMessage("Load successful: state loaded from the server.", true);
    })
    .catch(function (error) {
      showSyncMessage("Load failed: " + error.message + ". Current state was not changed.", false);
    });
}

// Reads the state and draws everything on the page.
// Never touches localStorage: displaying and persisting stay separate jobs.
function updateUI() {
  // 1. Calculate totals
  let total = 0;
  for (let i = 0; i < loot.length; i++) {
    total += loot[i].value * loot[i].quantity;
  }

  // 2. Render loot list
  let lootRows = document.getElementById("lootRows");
  lootRows.innerHTML = "";
  for (let i = 0; i < loot.length; i++) {
    let row = document.createElement("div");
    row.className = "loot-row";

    let nameCell = document.createElement("div");
    nameCell.className = "loot-cell";
    nameCell.innerText = loot[i].name;

    let valueCell = document.createElement("div");
    valueCell.className = "loot-cell";
    valueCell.innerText = loot[i].value.toFixed(2);

    let quantityCell = document.createElement("div");
    quantityCell.className = "loot-cell";
    quantityCell.innerText = loot[i].quantity;

    let actionCell = document.createElement("div");
    actionCell.className = "loot-cell loot-actions";

    let removeBtn = document.createElement("button");
    removeBtn.innerText = "Remove";
    removeBtn.addEventListener("click", function () {
      removeLoot(i);
    });

    actionCell.appendChild(removeBtn);
    row.appendChild(nameCell);
    row.appendChild(valueCell);
    row.appendChild(quantityCell);
    row.appendChild(actionCell);
    lootRows.appendChild(row);
  }

  // 3. Calculate split (uses the visible input so temporary invalid entries are reflected)
  let partyText = document.getElementById("partySize").value;
  let party = Number(partyText);
  let partyValid = true;
  if (partyText === "" || isNaN(party) || party % 1 !== 0 || party < 1) {
    partyValid = false;
  }
  let perMember = 0;
  if (partyValid) {
    perMember = total / party;
  }

  document.getElementById("listTotal").innerText = total.toFixed(2);
  document.getElementById("splitTotal").innerText = total.toFixed(2);
  document.getElementById("perMember").innerText = perMember.toFixed(2);

  // 4. Enable/disable Split button
  let hasLoot = loot.length > 0;
  if (hasLoot && partyValid) {
    document.getElementById("splitLoot").disabled = false;
  } else {
    document.getElementById("splitLoot").disabled = true;
  }

  // 5. Show/hide results
  if (hasLoot) {
    document.getElementById("noLootMessage").classList.add("hidden");
    document.getElementById("lootTable").classList.remove("hidden");
    document.getElementById("listTotalRow").classList.remove("hidden");
  } else {
    document.getElementById("noLootMessage").classList.remove("hidden");
    document.getElementById("lootTable").classList.add("hidden");
    document.getElementById("listTotalRow").classList.add("hidden");
  }

  if (hasLoot && partyValid) {
    document.getElementById("splitResults").classList.remove("hidden");
  } else {
    document.getElementById("splitResults").classList.add("hidden");
  }

  if (partyValid) {
    document.getElementById("partyMessage").innerText = "";
  } else {
    document.getElementById("partyMessage").innerText = "Enter a whole number of party members, 1 or more, to split the loot.";
  }
}

// Event listeners (no inline handlers)
document.getElementById("addLoot").addEventListener("click", addLoot);
document.getElementById("splitLoot").addEventListener("click", updateUI);
document.getElementById("partySize").addEventListener("input", handlePartySizeInput);
document.getElementById("resetAll").addEventListener("click", resetAll);
document.getElementById("syncToServer").addEventListener("click", syncToServer);
document.getElementById("loadFromServer").addEventListener("click", loadFromServer);

// Startup order matters: restore saved state first, THEN render it.
// (The script is loaded with defer, so the DOM already exists here.)
restoreState();
updateUI();