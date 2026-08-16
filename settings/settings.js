'use strict';

var settingsHomey;
var latestSnapshot = { devices: [], entries: [], generatedAt: null };

function onHomeyReady(Homey) {
  settingsHomey = Homey;
  bindTabs();
  document.getElementById('refresh').addEventListener('click', loadDiagnostics);
  document.getElementById('clear').addEventListener('click', clearDiagnostics);
  Homey.on('flexit_diagnostics_updated', scheduleRefresh);

  loadDiagnostics().finally(function () {
    Homey.ready();
  });

  window.setInterval(function () {
    if (!document.hidden) loadDiagnostics();
  }, 10000);
}

function callApi(method, path, body) {
  return new Promise(function (resolve, reject) {
    settingsHomey.api(method, path, body, function (error, result) {
      if (error) reject(error);
      else resolve(result);
    });
  });
}

var refreshTimer;
function scheduleRefresh() {
  window.clearTimeout(refreshTimer);
  refreshTimer = window.setTimeout(loadDiagnostics, 250);
}

async function loadDiagnostics() {
  var notice = document.getElementById('notice');
  notice.classList.remove('is-error');
  notice.textContent = 'Obnovujem diagnostiku…';
  try {
    latestSnapshot = await callApi('GET', '/diagnostics', null);
    renderAll();
    notice.textContent = latestSnapshot.devices.length
      ? 'Údaje sú aktuálne.'
      : 'Aplikácia zatiaľ neposlala stav žiadneho zariadenia.';
  } catch (error) {
    notice.classList.add('is-error');
    notice.textContent = 'Diagnostiku sa nepodarilo načítať: ' + errorMessage(error);
  }
}

function bindTabs() {
  var tabs = Array.from(document.querySelectorAll('[role="tab"]'));
  tabs.forEach(function (tab, index) {
    tab.addEventListener('click', function () { activateTab(tab); });
    tab.addEventListener('keydown', function (event) {
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
      event.preventDefault();
      var direction = event.key === 'ArrowRight' ? 1 : -1;
      var next = tabs[(index + direction + tabs.length) % tabs.length];
      activateTab(next);
      next.focus();
    });
  });
}

function activateTab(activeTab) {
  document.querySelectorAll('[role="tab"]').forEach(function (tab) {
    var active = tab === activeTab;
    tab.classList.toggle('is-active', active);
    tab.setAttribute('aria-selected', String(active));
    tab.tabIndex = active ? 0 : -1;
    document.getElementById(tab.dataset.panel).hidden = !active;
  });
}

function renderAll() {
  renderStatus(latestSnapshot.devices || []);
  renderEntries('changes-content', (latestSnapshot.entries || []).filter(function (entry) {
    return entry.level === 'change';
  }));
  renderEntries('log-content', latestSnapshot.entries || []);
  document.getElementById('updated-at').textContent = latestSnapshot.generatedAt
    ? 'Aktualizované ' + formatDate(latestSnapshot.generatedAt)
    : 'Zatiaľ neobnovené';
}

function renderStatus(devices) {
  var container = document.getElementById('status-content');
  container.replaceChildren();
  container.setAttribute('aria-busy', 'false');
  if (!devices.length) {
    container.appendChild(emptyState('Čakám na prvé údaje zo zariadenia Flexit.'));
    return;
  }

  devices.forEach(function (device) {
    var card = element('article', 'device-card');
    var heading = element('div', 'device-heading');
    var identity = document.createElement('div');
    var title = document.createElement('h2');
    title.textContent = device.name || 'Flexit';
    var address = element('p', 'device-address');
    address.textContent = (device.address || 'Bez IP adresy') + ':' + (device.port || 47808);
    identity.append(title, address);

    var badge = element('span', 'badge ' + safeConnection(device.connection));
    badge.textContent = connectionLabel(device.connection);
    heading.append(identity, badge);

    var metrics = element('dl', 'metrics');
    addMetric(metrics, 'Režim', valueLabel(device.values && device.values.flexit_mode));
    addMetric(metrics, 'Prívod', formatUnit(device.values && device.values.temp_supply, '°C'));
    addMetric(metrics, 'Ventilátory', fanLabel(device.values || {}));
    addMetric(metrics, 'Posledný kontakt', device.lastSuccessfulPollAt ? formatDate(device.lastSuccessfulPollAt) : 'Zatiaľ žiadny');
    card.append(heading, metrics);

    if (device.lastError) {
      var error = element('p', 'entry-details');
      error.textContent = 'Posledná chyba: ' + device.lastError;
      card.appendChild(error);
    }
    container.appendChild(card);
  });
}

function renderEntries(containerId, entries) {
  var container = document.getElementById(containerId);
  container.replaceChildren();
  if (!entries.length) {
    container.appendChild(emptyState(containerId === 'changes-content'
      ? 'Zatiaľ nebola zaznamenaná žiadna zmena.'
      : 'Diagnostický log je prázdny.'));
    return;
  }

  entries.slice().reverse().forEach(function (entry) {
    var item = element('article', 'entry ' + safeLevel(entry.level));
    item.appendChild(element('div', 'entry-marker'));
    var body = element('div', 'entry-body');
    var message = element('p', 'entry-message');
    message.textContent = entry.message;
    var time = element('p', 'entry-time');
    time.textContent = formatDate(entry.at) + ' · ' + levelLabel(entry.level);
    body.append(message, time);
    if (entry.details && Object.keys(entry.details).length) {
      var details = element('p', 'entry-details');
      details.textContent = detailsLabel(entry.details, containerId === 'log-content');
      body.appendChild(details);
    }
    item.appendChild(body);
    container.appendChild(item);
  });
}

function clearDiagnostics() {
  settingsHomey.confirm('Vymazať uloženú diagnostickú históriu?', function (error, confirmed) {
    if (error || !confirmed) return;
    callApi('DELETE', '/diagnostics', null)
      .then(function (snapshot) {
        latestSnapshot = snapshot;
        renderAll();
      })
      .catch(function (apiError) {
        settingsHomey.alert('Log sa nepodarilo vymazať: ' + errorMessage(apiError));
      });
  });
}

function addMetric(container, label, value) {
  var metric = element('div', 'metric');
  var term = document.createElement('dt');
  term.textContent = label;
  var description = document.createElement('dd');
  description.textContent = value;
  metric.append(term, description);
  container.appendChild(metric);
}

function element(tagName, className) {
  var node = document.createElement(tagName);
  node.className = className;
  return node;
}

function emptyState(message) {
  var node = element('div', 'empty-state');
  node.setAttribute('role', 'status');
  node.textContent = message;
  return node;
}

function safeConnection(value) {
  return ['connected', 'recovering', 'disconnected', 'initializing'].includes(value)
    ? value
    : 'initializing';
}

function safeLevel(value) {
  return ['info', 'warning', 'error', 'change'].includes(value) ? value : 'info';
}

function connectionLabel(value) {
  return ({ connected: 'Pripojené', recovering: 'Obnovujem', disconnected: 'Nedostupné', initializing: 'Spúšťam' })[value] || 'Neznáme';
}

function levelLabel(value) {
  return ({ info: 'Informácia', warning: 'Upozornenie', error: 'Chyba', change: 'Zmena' })[value] || 'Informácia';
}

function valueLabel(value) {
  return value == null ? '—' : String(value);
}

function formatUnit(value, unit) {
  return value == null ? '—' : value + ' ' + unit;
}

function fanLabel(values) {
  var supply = values.fan_speed_supply;
  var extract = values.fan_speed_extract;
  return supply == null && extract == null ? '—' : (supply ?? '—') + ' / ' + (extract ?? '—') + ' %';
}

function formatDate(value) {
  var date = new Date(value);
  return Number.isNaN(date.getTime()) ? 'Neznámy čas' : date.toLocaleString('sk-SK');
}

function detailsLabel(details, includeTechnical) {
  var labels = {
    device: 'Zariadenie',
    address: 'IP adresa',
    source: 'Zdroj',
    sourceDetail: 'Detail zdroja',
    previousMode: 'Predtým',
    requestedMode: 'Požadovaný program',
    actualMode: 'Výsledný program',
    result: 'Výsledok',
    error: 'Chyba',
    event: 'Udalosť',
    requestId: 'ID požiadavky',
    supersededRequestId: 'Nahradená požiadavka'
  };
  return Object.entries(details)
    .filter(function (pair) { return pair[1] !== undefined && pair[1] !== null && pair[1] !== ''; })
    .filter(function (pair) {
      return includeTechnical || !['event', 'requestId', 'supersededRequestId', 'address'].includes(pair[0]);
    })
    .map(function (pair) {
      var value = pair[1];
      if (pair[0] === 'source') value = sourceLabel(value);
      if (['previousMode', 'requestedMode', 'actualMode'].includes(pair[0])) value = modeLabel(value);
      if (pair[0] === 'result') value = resultLabel(value);
      return (labels[pair[0]] || pair[0]) + ': ' + String(value);
    })
    .join(' · ');
}

function sourceLabel(value) {
  return ({
    homey_flow: 'Homey Flow (vlastná karta Nastaviť program)',
    homey_control: 'Homey ovládanie (apka, dashboard alebo všeobecná Flow karta)',
    external: 'Flexit alebo iné externé ovládanie'
  })[value] || String(value);
}

function modeLabel(value) {
  return ({
    away: 'Preč',
    home: 'Doma',
    high: 'Vysoký výkon',
    cooker_hood: 'Digestor',
    fireplace: 'Krb'
  })[value] || String(value || 'Neznámy');
}

function resultLabel(value) {
  return ({
    command_sent: 'BACnet príkaz odoslaný',
    confirmed: 'Potvrdené zariadením',
    confirmed_no_change: 'Potvrdené, program už bol aktívny',
    external_change: 'Zistené čítaním zo zariadenia',
    failed: 'Príkaz zlyhal'
  })[value] || String(value);
}

function errorMessage(error) {
  return error && error.message ? error.message : String(error || 'Neznáma chyba');
}
