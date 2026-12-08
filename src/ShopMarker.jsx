import { Marker } from "react-leaflet";
import L from "leaflet";

const EASTER_BUNNY_ASSET = "/assets/easter-marker-bunny.png";
const EASTER_BUNNY_FALLBACK_ASSET = "/assets/easter-bunny.png";
const CHRISTMAS_ELF_ASSET = "/assets/christmas_elf.png";
const EASTER_EGG_PALETTES = [
  { shell: "linear-gradient(180deg, #ffb7c8 0%, #ff8ba7 100%)", stripeA: "#fff7b8", stripeB: "#f35b8c", dot: "#ffffff", text: "#5f1833" },
  { shell: "linear-gradient(180deg, #b9f3ff 0%, #72d6ff 100%)", stripeA: "#ffffff", stripeB: "#2aa9d9", dot: "#fff3a3", text: "#15435b" },
  { shell: "linear-gradient(180deg, #ffe08a 0%, #ffc44d 100%)", stripeA: "#ffffff", stripeB: "#ff7a59", dot: "#fff0c2", text: "#6a3d00" },
  { shell: "linear-gradient(180deg, #d8c6ff 0%, #b48cff 100%)", stripeA: "#fff6a8", stripeB: "#7b5ed8", dot: "#ffffff", text: "#3f2a6c" },
  { shell: "linear-gradient(180deg, #c8f7bf 0%, #91dc7b 100%)", stripeA: "#fff7cc", stripeB: "#3c9c68", dot: "#ffffff", text: "#1e4b35" },
];
const CHRISTMAS_BAUBLE_PALETTES = [
  { shell: "radial-gradient(circle at 30% 28%, #ff9aa9 0%, #dc2626 48%, #7f1d1d 100%)", band: "#fde68a", text: "#7f1d1d" },
  { shell: "radial-gradient(circle at 30% 28%, #86efac 0%, #15803d 50%, #064e3b 100%)", band: "#fcd34d", text: "#064e3b" },
  { shell: "radial-gradient(circle at 30% 28%, #fef9c3 0%, #d97706 54%, #78350f 100%)", band: "#ffffff", text: "#78350f" },
  { shell: "radial-gradient(circle at 30% 28%, #93c5fd 0%, #1d4ed8 50%, #1e3a8a 100%)", band: "#e2e8f0", text: "#1e3a8a" },
  { shell: "radial-gradient(circle at 30% 28%, #e9d5ff 0%, #9333ea 50%, #581c87 100%)", band: "#fde68a", text: "#581c87" },
  { shell: "radial-gradient(circle at 30% 28%, #a5f3fc 0%, #0891b2 50%, #164e63 100%)", band: "#ffffff", text: "#164e63" },
];

const getMarkerOpacity = (status) => {
  if (status === "permanent_closed") {
    return 0.4;
  }
  if (status === "seasonal_closed") {
    return 0.6;
  }
  return 1;
};

const getStableHash = (value) => {
  const input = String(value ?? "");
  let hash = 0;

  for (let index = 0; index < input.length; index += 1) {
    hash = ((hash << 5) - hash + input.charCodeAt(index)) | 0;
  }

  return Math.abs(hash);
};

const escapeHtml = (value) =>
  String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

const ShopMarker = ({
  shop,
  fetchShopDetails,
  fetchAndCenterShop,
  minValue,
  maxValue,
  colorScaleMin = null,
  colorScaleMax = null,
  displayValue,
  formatValue,
  invertScale,
  isFocused = false,
  seasonalVariant = null,
  encounterBunny = false,
  encounterElf = false,
}) => {
  const getColorForValue = (value, status) => {
    const iconOpacity = getMarkerOpacity(status);
    if (
      value === null ||
      value === undefined ||
      minValue === null ||
      maxValue === null ||
      Number.isNaN(value)
    ) {
      return `rgba(128, 128, 128, ${iconOpacity})`;
    }
    const effectiveMinValue = colorScaleMin ?? minValue;
    const effectiveMaxValue = colorScaleMax ?? maxValue;
    if (!invertScale && colorScaleMin !== null && value <= colorScaleMin) {
      return `rgba(0, 200, 0, ${iconOpacity})`;
    }
    if (!invertScale && colorScaleMax !== null && value >= colorScaleMax) {
      return `rgba(200, 0, 0, ${iconOpacity})`;
    }
    let ratio = effectiveMaxValue === effectiveMinValue ? 0.5 : (value - effectiveMinValue) / (effectiveMaxValue - effectiveMinValue);
    ratio = Math.min(Math.max(ratio, 0), 1);
    if (invertScale) {
      ratio = 1 - ratio;
    }
    const r = Math.floor(200 * ratio);
    const g = Math.floor(200 * (1 - ratio));
    return `rgba(${r}, ${g}, 0, ${iconOpacity})`;
  };

  const formattedValue =
    displayValue === null || displayValue === undefined
      ? "?"
      : formatValue
      ? formatValue(Number(displayValue))
      : `${Number(displayValue).toFixed(2)}`;

  const backgroundColor = getColorForValue(displayValue, shop.status);
  const isFavorite = Number(shop.is_favorit) === 1;
  const hasActivePersonalChallenge = Number(shop.has_active_personal_challenge ?? shop.has_active_challenge) === 1;
  const hasUpcomingPersonalChallenge = Number(shop.has_upcoming_personal_challenge) === 1;
  const hasActiveTeamChallenge = Number(shop.has_active_team_challenge) === 1;
  const hasAnyChallenge = hasActivePersonalChallenge || hasUpcomingPersonalChallenge || hasActiveTeamChallenge;
  const markerOpacity = getMarkerOpacity(shop.status);
  const placeType = shop.place_type || "ice_shop";
  const isSecondaryPlace = placeType !== "ice_shop";
  const stableHash = getStableHash(`${shop.eisdielen_id}:${shop.name}:${shop.latitude}:${shop.longitude}`);
  const showEasterStyle = seasonalVariant === "easter" && !isSecondaryPlace;
  const showChristmasStyle = seasonalVariant === "christmas" && !isSecondaryPlace;
  const easterPalette = EASTER_EGG_PALETTES[stableHash % EASTER_EGG_PALETTES.length];
  const baublePalette = CHRISTMAS_BAUBLE_PALETTES[stableHash % CHRISTMAS_BAUBLE_PALETTES.length];
  const bunnyOnLeft = stableHash % 2 === 0;
  const size = isFocused ? 48 : 40;
  const borderColor = isFavorite ? "#ffd54a" : "#ffffff";
  const textColor = isFavorite ? "#ffd54a" : "#ffffff";
  const focusGlow = isFocused ? "0 0 0 4px rgba(255, 111, 0, 0.35), 0 6px 18px rgba(0,0,0,0.35)" : "0 3px 10px rgba(0,0,0,0.25)";
  const challengeBadges = [
    hasActiveTeamChallenge
      ? { title: "Aktive Team-Challenge", label: "T", background: "#087f8c", color: "#ffffff", border: "#ffffff" }
      : null,
    hasActivePersonalChallenge
      ? { title: "Aktive Challenge", label: "C", background: "#ff6f00", color: "#ffffff", border: "#ffffff" }
      : null,
    !hasActivePersonalChallenge && hasUpcomingPersonalChallenge
      ? { title: "Challenge startet spaeter", label: "C", background: "#d6d8dd", color: "#636a75", border: "#ffffff" }
      : null,
  ].filter(Boolean);
  const challengeBadgeHtml = challengeBadges.length
    ? `<div style="position:absolute; top:-5px; right:-5px; display:flex; gap:2px; align-items:center;">
        ${challengeBadges.map((badge) => `
          <div title="${badge.title}" style="width:18px; height:18px; border-radius:50%; background:${badge.background}; color:${badge.color}; border:2px solid ${badge.border}; box-shadow:0 2px 7px rgba(0,0,0,0.25); font-size:10px; line-height:14px; text-align:center; font-weight:800; opacity:${markerOpacity}; box-sizing:border-box;">
            ${badge.label}
          </div>
        `).join("")}
      </div>`
    : "";
  const markerWidth = showEasterStyle ? (isFocused ? 64 : 56) : showChristmasStyle ? (isFocused ? 58 : 50) : size;
  const markerHeight = showEasterStyle ? (isFocused ? 66 : 58) : showChristmasStyle ? (isFocused ? 64 : 56) : size;
  const eggWidth = showEasterStyle ? (isFocused ? 46 : 40) : size;
  const eggHeight = showEasterStyle ? (isFocused ? 58 : 50) : size;
  const eggLeft = Math.round((markerWidth - eggWidth) / 2);
  const eggTop = Math.round((markerHeight - eggHeight) / 2);
  const baubleSize = isFocused ? 48 : 42;
  const baubleLeft = Math.round((markerWidth - baubleSize) / 2);
  const baubleTop = Math.max(8, markerHeight - baubleSize - 1);
  const escapedValue = escapeHtml(formattedValue);
  const secondaryMarkerBackground = placeType === "restaurant"
    ? "linear-gradient(180deg,#7c6be8 0%,#4f46b8 100%)"
    : "linear-gradient(180deg,#38bdf8 0%,#2563eb 100%)";
  const secondarySymbolSize = placeType === "restaurant"
    ? (isFocused ? 25 : 22)
    : (isFocused ? 20 : 17);
  const bunnyStyle = encounterBunny
    ? `position:absolute; top:-24px; ${bunnyOnLeft ? "left:-4px; transform:rotate(-4deg);" : "right:-4px; transform:scaleX(-1) rotate(4deg);"} width:${isFocused ? 58 : 54}px; height:auto; z-index:0; pointer-events:auto; cursor:pointer; filter:drop-shadow(0 7px 14px rgba(0,0,0,0.32));`
    : `position:absolute; top:-12px; ${bunnyOnLeft ? "left:1px; transform:rotate(-5deg);" : "right:1px; transform:scaleX(-1) rotate(5deg);"} width:${isFocused ? 40 : 36}px; height:auto; z-index:0; pointer-events:none; filter:drop-shadow(0 5px 10px rgba(0,0,0,0.24));`;
  const bunnyHtml = encounterBunny ? `
    <img
      src="${EASTER_BUNNY_ASSET}"
      alt=""
      aria-hidden="true"
      title="${encounterBunny ? "Osterhase" : ""}"
      class="shop-marker-bunny shop-marker-bunny--encounter"
      onerror="if(this.dataset.fallbackApplied==='1'){this.style.display='none';}else{this.dataset.fallbackApplied='1';this.src='${EASTER_BUNNY_FALLBACK_ASSET}';}"
      style="${bunnyStyle}"
    />
  ` : "";
  const elfStyle = `position:absolute; top:-32px; ${bunnyOnLeft ? "left:-14px; transform:rotate(-4deg);" : "right:-14px; transform:scaleX(-1) rotate(4deg);"} width:${isFocused ? 58 : 54}px; height:auto; padding:6px; box-sizing:content-box; z-index:4; pointer-events:auto; cursor:pointer; filter:drop-shadow(0 0 9px rgba(250, 204, 21, 0.85)) drop-shadow(0 7px 14px rgba(0,0,0,0.34));`;
  const elfGlowStyle = `position:absolute; top:-30px; ${bunnyOnLeft ? "left:-12px;" : "right:-12px;"} width:${isFocused ? 60 : 56}px; height:${isFocused ? 60 : 56}px; border-radius:50%; background:radial-gradient(circle, rgba(254, 240, 138, 0.72) 0%, rgba(254, 240, 138, 0) 72%); z-index:1; pointer-events:none;`;
  const elfHtml = encounterElf ? `
    <div style="${elfGlowStyle}" aria-hidden="true"></div>
    <img
      src="${CHRISTMAS_ELF_ASSET}"
      alt=""
      aria-hidden="true"
      title="Weihnachtswichtel"
      class="shop-marker-bunny shop-marker-elf--encounter"
      style="${elfStyle}"
    />
  ` : "";
  const defaultMarkerHtml = `
    <div class="price-icon-wrapper" style="position:relative; width:${size}px; height:${size}px; overflow:visible;">
      ${elfHtml}
      <div class="price-icon-circle" style="position:relative; z-index:1; background-color:${backgroundColor}; color:${textColor}; text-align:center; border-radius:50%; width:${size}px; height:${size}px; border:3px solid ${borderColor}; box-shadow:${focusGlow}; font-weight:400; font-size:${isFocused ? 12 : 11}px; font-family:'Segoe UI', Tahoma, Arial, sans-serif; line-height:1; white-space:nowrap; display:flex; align-items:center; justify-content:center; padding:0 4px; transform:${isFocused ? "scale(1.05)" : "scale(1)"}; box-sizing:border-box;">
        ${escapedValue}
      </div>
      ${challengeBadgeHtml}
    </div>
  `;
  const secondaryMarkerHtml = `
    <div style="position:relative; width:${size}px; height:${size}px; overflow:visible;">
      ${elfHtml}
      <div title="${placeType === "restaurant" ? "Restaurant/Café mit Eisangebot" : "Temporärer Eisstand"}" style="position:relative; z-index:1; width:${size}px; height:${size}px; box-sizing:border-box; display:flex; align-items:center; justify-content:center; border:3px solid #ffffff; border-radius:${placeType === "restaurant" ? "12px" : "50% 50% 50% 0"}; transform:${placeType === "temporary_stand" ? "rotate(-45deg)" : "none"}; background:${secondaryMarkerBackground}; box-shadow:${focusGlow}; opacity:${markerOpacity}; font-size:${secondarySymbolSize}px;">
        <span style="transform:${placeType === "temporary_stand" ? "rotate(45deg)" : "none"}; line-height:1;">${placeType === "restaurant" ? "🍽" : "⏱"}</span>
      </div>
      <span style="position:absolute; right:-7px; bottom:-5px; z-index:2; min-width:20px; padding:2px 4px; border-radius:999px; background:#ffffff; color:#3d2c00; border:1px solid rgba(47,33,0,.14); box-shadow:0 2px 6px rgba(0,0,0,.2); font-size:9px; font-weight:800; text-align:center;">${escapedValue}</span>
    </div>
  `;
  const easterMarkerHtml = `
    <div class="price-icon-wrapper" style="position:relative; width:${markerWidth}px; height:${markerHeight}px; overflow:visible;">
      ${bunnyHtml}
      <div style="position:absolute; left:${eggLeft}px; top:${eggTop}px; width:${eggWidth}px; height:${eggHeight}px; z-index:1; opacity:${markerOpacity};">
        <div style="position:absolute; inset:0; border-radius:54% 54% 48% 48% / 63% 63% 38% 38%; background:${easterPalette.shell}; border:3px solid ${borderColor}; box-shadow:${focusGlow}; transform:${isFocused ? "scale(1.04)" : "scale(1)"}; box-sizing:border-box;"></div>
        <div style="position:absolute; left:8%; top:31%; width:84%; height:12%; border-radius:999px; background:${easterPalette.stripeA}; transform:rotate(-7deg); opacity:0.95;"></div>
        <div style="position:absolute; left:15%; top:49%; width:70%; height:11%; border-radius:999px; background:${easterPalette.stripeB}; transform:rotate(6deg); opacity:0.95;"></div>
        <div style="position:absolute; left:19%; top:20%; width:10px; height:10px; border-radius:50%; background:${easterPalette.dot}; opacity:0.95;"></div>
        <div style="position:absolute; right:18%; top:24%; width:8px; height:8px; border-radius:50%; background:${easterPalette.dot}; opacity:0.9;"></div>
        <div style="position:absolute; left:50%; top:53%; transform:translate(-50%, -50%); max-width:78%; color:${easterPalette.text}; background:rgba(255,255,255,0.82); border:1px solid rgba(255,255,255,0.96); border-radius:999px; box-shadow:0 2px 6px rgba(0,0,0,0.18); padding:${isFocused ? "3px 6px" : "2px 5px"}; text-align:center; font-weight:800; font-size:${isFocused ? 12 : 11}px; font-family:'Segoe UI', Tahoma, Arial, sans-serif; line-height:1.05; white-space:nowrap; text-shadow:none; backdrop-filter:blur(1px); z-index:2;">
          ${escapedValue}
        </div>
      </div>
      ${challengeBadgeHtml}
    </div>
  `;
  const christmasMarkerHtml = `
    <div class="price-icon-wrapper" style="position:relative; width:${markerWidth}px; height:${markerHeight}px; overflow:visible;">
      ${elfHtml}
      <div style="position:absolute; left:50%; top:${Math.max(0, baubleTop - 10)}px; transform:translateX(-50%); width:8px; height:8px; border-radius:50%; border:2px solid #f59e0b; box-sizing:border-box; z-index:1;"></div>
      <div style="position:absolute; left:50%; top:${Math.max(3, baubleTop - 5)}px; transform:translateX(-50%); width:14px; height:7px; border-radius:3px 3px 2px 2px; background:linear-gradient(90deg, #b45309 0%, #fde047 50%, #b45309 100%); border:1px solid #92400e; box-sizing:border-box; z-index:2;"></div>
      <div style="position:absolute; left:${baubleLeft}px; top:${baubleTop}px; width:${baubleSize}px; height:${baubleSize}px; border-radius:50%; background:${baublePalette.shell}; border:2.5px solid ${borderColor}; box-shadow:${focusGlow}; opacity:${markerOpacity}; transform:${isFocused ? "scale(1.05)" : "scale(1)"}; overflow:hidden; box-sizing:border-box; z-index:1;">
        <div style="position:absolute; left:16%; top:13%; width:26%; height:22%; border-radius:50%; background:rgba(255,255,255,0.52); transform:rotate(-24deg);"></div>
        <div style="position:absolute; left:-8%; top:42%; width:116%; height:14%; background:${baublePalette.band}; opacity:0.86; transform:rotate(-8deg);"></div>
        <div style="position:absolute; left:50%; top:54%; transform:translate(-50%, -50%); max-width:86%; color:${baublePalette.text}; background:rgba(255,255,255,0.9); border:1px solid rgba(255,255,255,0.98); border-radius:999px; box-shadow:0 2px 6px rgba(0,0,0,0.22); padding:${isFocused ? "3px 6px" : "2px 5px"}; text-align:center; font-weight:800; font-size:${isFocused ? 11.5 : 10.5}px; font-family:'Segoe UI', Tahoma, Arial, sans-serif; line-height:1.05; white-space:nowrap; z-index:2;">
          ${escapedValue}
        </div>
      </div>
      ${challengeBadgeHtml ? `<div style="position:relative; z-index:3;">${challengeBadgeHtml}</div>` : ""}
    </div>
  `;

  return (
    <Marker
      position={[shop.latitude, shop.longitude]}
      shopId={Number(shop.eisdielen_id)}
      isFavorite={isFavorite}
      hasActiveChallenge={hasActivePersonalChallenge}
      hasUpcomingChallenge={hasUpcomingPersonalChallenge}
      hasActiveTeamChallenge={hasActiveTeamChallenge}
      hasAnyChallenge={hasAnyChallenge}
      displayValue={displayValue}
      icon={L.divIcon({
        className: "price-icon",
        html: showEasterStyle ? easterMarkerHtml : showChristmasStyle ? christmasMarkerHtml : isSecondaryPlace ? secondaryMarkerHtml : defaultMarkerHtml,
        iconSize: [markerWidth, markerHeight],
        iconAnchor: [Math.round(markerWidth / 2), Math.round(markerHeight / 2)],
        popupAnchor: [0, -Math.round(markerHeight / 2)],
      })}
      eventHandlers={{
        click: (event) => {
          const clickedBunny = event?.originalEvent?.target?.closest?.('.shop-marker-bunny--encounter');
          if (clickedBunny) {
            window.dispatchEvent(new CustomEvent('seasonal:easter-bunny-click', {
              detail: { shopId: Number(shop.eisdielen_id) },
            }));
            return;
          }
          const clickedElf = event?.originalEvent?.target?.closest?.('.shop-marker-elf--encounter');
          if (clickedElf) {
            window.dispatchEvent(new CustomEvent('seasonal:christmas-elf-click', {
              detail: { shopId: Number(shop.eisdielen_id) },
            }));
            return;
          }
          fetchShopDetails(shop);
        },
      }}
    ></Marker>
  );
};

export default ShopMarker;
