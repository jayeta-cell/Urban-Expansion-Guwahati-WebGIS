// ============================================================
// CREATE MAP
// ============================================================

var leftLayer;
var rightLayer;
var map = L.map('map', {
    dragging: false,
    touchZoom: false,
    doubleClickZoom: false,
    scrollWheelZoom: false,
    boxZoom: false,
    keyboard: false,
    tap: false
});

// Satellite basemap
L.tileLayer(
'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
{
    attribution: 'Tiles © Esri',
    maxZoom: 19
}).addTo(map);

// Add scale control
L.control.scale({
    position: 'bottomleft',
    metric: true,
    imperial: false
}).addTo(map);

// ============================================================
// LOAD GEOTIFFS
// ============================================================

async function loadMaps() {

    // ---------- 2005 ----------
    const response2005 = await fetch("Data/Builtup_2005.tif");
    const arrayBuffer2005 = await response2005.arrayBuffer();
    const georaster2005 = await parseGeoraster(arrayBuffer2005);

    leftLayer = new GeoRasterLayer({
        georaster: georaster2005,
        opacity: 0.75,
        pixelValuesToColorFn: function (values) {
            if (values[0] === 1)
                return "#D32F2F";   // Professional GIS Red
            return null;            // Transparent
        },
        resolution: 512,
        updateWhenZooming: true,
        updateWhenPanning: true
    });

    // ---------- 2025 ----------
    const response2025 = await fetch("Data/Builtup_2025.tif");
    const arrayBuffer2025 = await response2025.arrayBuffer();
    const georaster2025 = await parseGeoraster(arrayBuffer2025);

    rightLayer = new GeoRasterLayer({
        georaster: georaster2025,
        opacity: 0.75,
        pixelValuesToColorFn: function (values) {
            if (values[0] === 1)
                return "#D32F2F";   // Professional GIS Red
            return null;            // Transparent
        },
        resolution: 512,
        updateWhenZooming: true,
        updateWhenPanning: true
    });

    leftLayer.addTo(map);
    rightLayer.addTo(map);

    map.fitBounds(leftLayer.getBounds());
    
    // ============================================================
    // LOCK MAP TO STUDY AREA (NEW CODE)
    // ============================================================
    
    lockMapBounds();

    // Initialize swipe slider
    initializeSwipe();
}

loadMaps();

// ============================================================
// LOCK MAP BOUNDS FUNCTION (NEW)
// ============================================================

function lockMapBounds() {
    var bounds = leftLayer.getBounds();
    var maxBounds = bounds.pad(0.1);
    
    map.setMaxBounds(maxBounds);
    map.on('drag', function() {
        map.panInsideBounds(maxBounds, { animate: false });
    });
}

// ============================================================
// CUSTOM SWIPE SLIDER FOR GEORASTERLAYER
// ============================================================

var swipeHandle;
var isSliding = false;
var swipeX = 0;
var rafId = null;
var mapWrapper;
var mapDraggingWasEnabled = false;

function initializeSwipe() {
    swipeHandle = document.getElementById('swipe-handle');
    mapWrapper = document.querySelector('.map-wrapper');
    
    if (!swipeHandle || !mapWrapper) {
        console.error('Swipe handle or map wrapper not found');
        return;
    }

    // Initial setup
    setTimeout(function() {
        var mapContainer = document.getElementById('map');
        swipeX = mapContainer.offsetWidth / 2;
        
        setupClipping();
        
        // Mouse events
        swipeHandle.addEventListener('mousedown', startSlide);
        document.addEventListener('mousemove', doSlide);
        document.addEventListener('mouseup', stopSlide);

        // Touch events with passive: false to allow preventDefault
        swipeHandle.addEventListener('touchstart', startSlide, { passive: false });
        document.addEventListener('touchmove', doSlide, { passive: false });
        document.addEventListener('touchend', stopSlide, { passive: false });

        // Continuous clip reapplication on every animation frame
        function continuousClip() {
            reapplyClipping();
            requestAnimationFrame(continuousClip);
        }
        rafId = requestAnimationFrame(continuousClip);

        // Listen to map events
        map.on('move', function() {
            setTimeout(reapplyClipping, 10);
        });

        map.on('zoom', function() {
            setTimeout(reapplyClipping, 50);
        });

        map.on('resize', function() {
            setupClipping();
        });

    }, 500);
}

function startSlide(e) {
    isSliding = true;
    swipeHandle.classList.add('dragging');
    
    // Disable map dragging on touch/mouse down
    mapDraggingWasEnabled = map.dragging.enabled();
    map.dragging.disable();
    
    e.preventDefault();
}

function stopSlide(e) {
    isSliding = false;
    swipeHandle.classList.remove('dragging');
    
    // Re-enable map dragging on touch/mouse up
    if (mapDraggingWasEnabled) {
        map.dragging.enable();
    }
    
    if (e) {
        e.preventDefault();
    }
}

function doSlide(e) {
    if (!isSliding) return;

    var mapWrapper = document.querySelector('.map-wrapper');
    var rect = mapWrapper.getBoundingClientRect();

    var x;
    if (e.touches) {
        x = e.touches[0].clientX - rect.left;
    } else {
        x = e.clientX - rect.left;
    }

    // Clamp to bounds
    x = Math.max(0, Math.min(x, rect.width));

    // Update handle position
    swipeHandle.style.left = x + 'px';
    swipeX = x;
    
    e.preventDefault();
}

function setupClipping() {
    var mapContainer = document.getElementById('map');
    var midpoint = mapContainer.offsetWidth / 2;

    swipeHandle.style.left = midpoint + 'px';
    swipeX = midpoint;
    reapplyClipping();
}

function reapplyClipping() {
    if (!leftLayer || !rightLayer) return;

    var mapContainer = document.getElementById('map');
    var leftContainer = leftLayer.getContainer();
    var rightContainer = rightLayer.getContainer();

    if (!leftContainer || !rightContainer) return;

    var mapWidth = mapContainer.offsetWidth;
    
    // Calculate percentage based on actual swipeX pixel position
    var percentageFromLeft = (swipeX / mapWidth) * 100;
    
    // Find all canvas elements
    var leftCanvases = leftContainer.querySelectorAll('canvas');
    var rightCanvases = rightContainer.querySelectorAll('canvas');

    // LEFT layer (2005): Show only LEFT side (from 0 to swipeX)
    // Hide everything to the RIGHT of swipeX
    leftCanvases.forEach(function(canvas) {
        canvas.style.clipPath = 'inset(0 ' + (100 - percentageFromLeft) + '% 0 0)';
    });

    // RIGHT layer (2025): Show only RIGHT side (from swipeX to end)
    // Hide everything to the LEFT of swipeX
    rightCanvases.forEach(function(canvas) {
        canvas.style.clipPath = 'inset(0 0 0 ' + percentageFromLeft + '%)';
    });
}
