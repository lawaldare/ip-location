"use strict";

// My IP & Location — vanilla JS, no build step, no API key.
// The viewer's own public IP is only visible to a request made from
// their browser, so everything below runs client-side:
//   ipinfo.io   primary IP + location lookup
//   GeoJS       fallback if ipinfo does not answer
//   ipify       IPv4 / IPv6 pair (best effort)
// Nothing is stored anywhere.

var els = {
  loading: document.getElementById("loading"),
  error: document.getElementById("error"),
  result: document.getElementById("result"),
  ip: document.getElementById("ip"),
  place: document.getElementById("place"),
  checked: document.getElementById("checked"),
  pair: document.getElementById("pair"),
  details: document.getElementById("details"),
  bogon: document.getElementById("bogon"),
  copyIp: document.getElementById("copy-ip"),
  copyDetails: document.getElementById("copy-details"),
  refresh: document.getElementById("refresh"),
  retry: document.getElementById("retry")
};

var current = null;      // last IpInfo shown
var clockTimer = null;   // ticks the "time there now" row

function fetchJson(url) {
  return fetch(url, {
    headers: { accept: "application/json" },
    signal: AbortSignal.timeout(8000)
  }).then(function (response) {
    if (!response.ok) throw new Error("HTTP " + response.status);
    return response.json();
  });
}

function str(value) {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function num(value) {
  var n = typeof value === "string" ? Number(value) : value;
  return typeof n === "number" && isFinite(n) ? n : null;
}

function viaIpinfo() {
  return fetchJson("https://ipinfo.io/json").then(function (data) {
    var ip = str(data.ip);
    if (!ip) throw new Error("No IP in response");
    var loc = str(data.loc);
    var parts = loc ? loc.split(",") : [];
    var org = str(data.org);
    var match = org ? org.match(/^(AS\d+)\s+(.*)$/) : null;
    return {
      ip: ip,
      city: str(data.city),
      region: str(data.region),
      countryCode: str(data.country),
      countryName: null,
      postal: str(data.postal),
      latitude: num(parts[0]),
      longitude: num(parts[1]),
      isp: match ? match[2] : org,
      asn: match ? match[1] : null,
      hostname: str(data.hostname),
      timezone: str(data.timezone),
      accuracyKm: null,
      bogon: data.bogon === true,
      anycast: data.anycast === true,
      source: "ipinfo.io"
    };
  });
}

function viaGeojs() {
  return fetchJson("https://get.geojs.io/v1/ip/geo.json").then(function (data) {
    var ip = str(data.ip);
    if (!ip) throw new Error("No IP in response");
    var asnNumber = num(data.asn);
    return {
      ip: ip,
      city: str(data.city),
      region: str(data.region),
      countryCode: str(data.country_code),
      countryName: str(data.country),
      postal: null,
      latitude: num(data.latitude),
      longitude: num(data.longitude),
      isp: str(data.organization_name),
      asn: asnNumber ? "AS" + asnNumber : null,
      hostname: null,
      timezone: str(data.timezone),
      accuracyKm: num(data.accuracy),
      bogon: false,
      anycast: false,
      source: "GeoJS"
    };
  });
}

function fetchMyIp() {
  return viaIpinfo().catch(viaGeojs);
}

function fetchIpPair() {
  return Promise.allSettled([
    fetchJson("https://api.ipify.org?format=json"),
    fetchJson("https://api64.ipify.org?format=json")
  ]).then(function (results) {
    var v4 = results[0].status === "fulfilled" ? str(results[0].value.ip) : null;
    var v6 = results[1].status === "fulfilled" ? str(results[1].value.ip) : null;
    return {
      ipv4: v4 && v4.indexOf(":") === -1 ? v4 : null,
      ipv6: v6 && v6.indexOf(":") !== -1 ? v6 : null
    };
  });
}

function countryDisplay(info) {
  if (info.countryName) return info.countryName;
  if (!info.countryCode) return null;
  try {
    return new Intl.DisplayNames(["en-GB"], { type: "region" }).of(info.countryCode) || info.countryCode;
  } catch (e) {
    return info.countryCode;
  }
}

function locationLine(info) {
  var parts = [info.city, info.region, countryDisplay(info)].filter(function (part, index, all) {
    return Boolean(part) && all.indexOf(part) === index;
  });
  return parts.length ? parts.join(", ") : null;
}

function timeInZone(timezone) {
  try {
    return new Intl.DateTimeFormat("en-GB", {
      timeZone: timezone,
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false
    }).format(new Date());
  } catch (e) {
    return null;
  }
}

function addRow(label, build) {
  var row = document.createElement("div");
  row.className = "row";
  var dt = document.createElement("dt");
  dt.textContent = label;
  var dd = document.createElement("dd");
  build(dd);
  row.appendChild(dt);
  row.appendChild(dd);
  els.details.appendChild(row);
  return dd;
}

function textRow(label, value) {
  addRow(label, function (dd) { dd.textContent = value; });
}

function renderDetails(info) {
  els.details.textContent = "";
  els.bogon.hidden = !info.bogon;
  els.details.hidden = info.bogon;
  if (clockTimer) { clearInterval(clockTimer); clockTimer = null; }
  if (info.bogon) return;

  var country = countryDisplay(info);
  if (info.city) textRow("City", info.city);
  if (info.region) textRow("Region", info.region);
  if (country) {
    textRow("Country", country + (info.countryCode && country !== info.countryCode
      ? " (" + info.countryCode + ")" : ""));
  }
  if (info.postal) textRow("Postal code", info.postal);
  if (info.isp) textRow("Network / ISP", info.isp);
  if (info.asn) {
    addRow("ASN", function (dd) {
      var span = document.createElement("span");
      span.className = "mono";
      span.textContent = info.asn;
      dd.appendChild(span);
    });
  }
  if (info.hostname) {
    addRow("Hostname", function (dd) {
      var span = document.createElement("span");
      span.className = "mono";
      span.textContent = info.hostname;
      dd.appendChild(span);
    });
  }
  if (info.timezone) {
    var dd = addRow("Timezone", function (cell) {
      cell.appendChild(document.createTextNode(info.timezone.replace(/_/g, " ")));
      var span = document.createElement("span");
      span.className = "dim";
      cell.appendChild(span);
      cell._clock = span;
    });
    var tick = function () {
      var t = timeInZone(info.timezone);
      dd._clock.textContent = t ? " · " + t + " there now" : "";
    };
    tick();
    clockTimer = setInterval(tick, 1000);
  }
  if (info.latitude != null && info.longitude != null) {
    addRow("Coordinates", function (cell) {
      var span = document.createElement("span");
      span.className = "mono";
      span.textContent = info.latitude.toFixed(4) + ", " + info.longitude.toFixed(4);
      cell.appendChild(span);
      if (info.accuracyKm != null) {
        var dim = document.createElement("span");
        dim.className = "dim";
        dim.textContent = " (±" + info.accuracyKm + " km)";
        cell.appendChild(dim);
      }
      cell.appendChild(document.createTextNode(" "));
      var link = document.createElement("a");
      link.href = "https://www.google.com/maps/search/?api=1&query=" +
        info.latitude + "," + info.longitude;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.textContent = "Open in maps";
      cell.appendChild(link);
    });
  }
  if (info.anycast) textRow("Anycast", "Yes — shared across locations");
}

function renderPair(pair, mainIp) {
  els.pair.textContent = "";
  [["IPv4", pair.ipv4], ["IPv6", pair.ipv6]].forEach(function (entry) {
    if (!entry[1] || entry[1] === mainIp) return;
    var p = document.createElement("p");
    var label = document.createElement("span");
    label.className = "label";
    label.textContent = entry[0];
    var value = document.createElement("span");
    value.className = "mono";
    value.textContent = entry[1];
    p.appendChild(label);
    p.appendChild(value);
    els.pair.appendChild(p);
  });
}

function summaryText(info) {
  var lines = ["IP address: " + info.ip];
  var place = locationLine(info);
  if (place) lines.push("Location: " + place);
  if (info.postal) lines.push("Postal code: " + info.postal);
  if (info.isp) lines.push("Network / ISP: " + info.isp + (info.asn ? " (" + info.asn + ")" : ""));
  if (info.hostname) lines.push("Hostname: " + info.hostname);
  if (info.latitude != null && info.longitude != null) {
    lines.push("Coordinates: " + info.latitude + ", " + info.longitude);
  }
  if (info.timezone) lines.push("Timezone: " + info.timezone);
  return lines.join("\n");
}

function copyText(text) {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    return navigator.clipboard.writeText(text).then(function () { return true; })
      .catch(function () { return fallbackCopy(text); });
  }
  return Promise.resolve(fallbackCopy(text));
}

function fallbackCopy(text) {
  var area = document.createElement("textarea");
  area.value = text;
  area.style.position = "fixed";
  area.style.opacity = "0";
  document.body.appendChild(area);
  area.select();
  var ok = false;
  try { ok = document.execCommand("copy"); } catch (e) { ok = false; }
  area.remove();
  return ok;
}

function wireCopy(button, getText, idleLabel) {
  button.addEventListener("click", function () {
    if (!current) return;
    copyText(getText()).then(function (ok) {
      button.textContent = ok ? "Copied" : "Copy failed";
      setTimeout(function () { button.textContent = idleLabel; }, 2000);
    });
  });
}

var checking = false;

function check() {
  if (checking) return;
  checking = true;
  els.refresh.disabled = true;
  els.refresh.textContent = "Checking…";
  els.retry.disabled = true;

  Promise.all([fetchMyIp(), fetchIpPair()]).then(function (results) {
    var info = results[0];
    current = info;
    els.loading.hidden = true;
    els.error.hidden = true;
    els.result.hidden = false;
    els.ip.textContent = info.ip;
    var place = locationLine(info);
    els.place.hidden = !place;
    els.place.textContent = place ? "📍 " + place : "";
    els.checked.textContent = "Checked " + new Date().toLocaleTimeString("en-GB", {
      hour: "2-digit", minute: "2-digit", second: "2-digit"
    }) + " · via " + info.source;
    renderPair(results[1], info.ip);
    renderDetails(info);
  }).catch(function () {
    if (current) {
      els.checked.textContent += " · last refresh failed, showing previous result";
    } else {
      els.loading.hidden = true;
      els.result.hidden = true;
      els.error.hidden = false;
    }
  }).finally(function () {
    checking = false;
    els.refresh.disabled = false;
    els.refresh.textContent = "Refresh";
    els.retry.disabled = false;
  });
}

wireCopy(els.copyIp, function () { return current.ip; }, "Copy");
wireCopy(els.copyDetails, function () { return summaryText(current); }, "Copy details");
els.refresh.addEventListener("click", check);
els.retry.addEventListener("click", check);

check();
