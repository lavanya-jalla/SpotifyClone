// script.js — robust version with debug logs
console.log("script.js loaded");

let currentSong = new Audio();
let songs = [];
let currFolder = ""; // e.g. "songs/dearcomrade"

// nice helper
function secondsToMinutesSeconds(seconds) {
    if (isNaN(seconds) || seconds < 0) return "00:00";
    const minutes = Math.floor(seconds / 60);
    const remainingSeconds = Math.floor(seconds % 60);
    return `${String(minutes).padStart(2, "0")}:${String(remainingSeconds).padStart(2, "0")}`;
}

function normalizeFolder(folder) {
    if (!folder) return "";
    folder = folder.toString();
    if (folder.startsWith("/")) folder = folder.slice(1);
    if (folder.endsWith("/")) folder = folder.slice(0, -1);
    return folder;
}

async function getSongs(folder) {
    folder = normalizeFolder(folder);
    // support passing either "songs/dearcomrade" or "dearcomrade"
    if (!folder) return [];
    if (!folder.startsWith("songs/")) {
        // if user passed just "dearcomrade", assume songs/<name>
        if (folder.split("/").length === 1) folder = `songs/${folder}`;
    }
    currFolder = folder;
    songs = [];

    const dirUrl = `/${folder}/`;
    console.log("getSongs: scanning", dirUrl);

    try {
        const res = await fetch(dirUrl);
        if (!res.ok) {
            console.warn(`getSongs: fetch ${dirUrl} returned ${res.status}`);
        } else {
            const text = await res.text();
            // parse returned HTML to find anchors
            const div = document.createElement("div");
            div.innerHTML = text;
            const anchors = Array.from(div.getElementsByTagName("a"));

            for (const a of anchors) {
                // resolve href against directory URL to handle relative links
                const rawHref = a.getAttribute("href") || a.href;
                let url;
                try {
                    url = new URL(rawHref, window.location.origin + dirUrl);
                } catch (err) {
                    // fallback: skip bad href
                    continue;
                }
                if (url.pathname.toLowerCase().endsWith(".mp3")) {
                    const filename = decodeURIComponent(url.pathname.split("/").pop());
                    songs.push(filename);
                }
            }
        }
    } catch (err) {
        console.error("getSongs: error fetching folder listing:", err);
    }

    // Render song list in the left panel
    const songUL = document.querySelector(".songList ul");
    if (!songUL) {
        console.error("getSongs: .songList ul not found in DOM");
        return songs;
    }
    songUL.innerHTML = "";

    if (!songs.length) {
        songUL.innerHTML = `<li style="color:white; padding:10px;">No songs found in ${folder}</li>`;
    } else {
        for (const s of songs) {
            const li = document.createElement("li");
            li.dataset.file = s;
            li.innerHTML = `
                <img class="invert" width="34" src="img/music.svg" alt="">
                <div class="info">
                    <div>${s}</div>
                    <div>Lavanyaaa</div>
                </div>
                <div class="playnow">
                    <span>Play Now</span>
                    <img class="invert" src="img/play.svg" alt="">
                </div>
            `;
            li.addEventListener("click", () => {
                playMusic(li.dataset.file);
            });
            songUL.appendChild(li);
        }
    }

    console.log("getSongs: found", songs.length, "songs in", folder);
    return songs;
}

const playMusic = (track, pause = false) => {
    if (!track) {
        console.warn("playMusic: empty track");
        return;
    }
    // ensure spaces and special chars are encoded in URL
    const encodedTrack = encodeURIComponent(track).replace(/%20/g, "%20");
    // assemble URL; currFolder should be like "songs/dearcomrade"
    currentSong.src = `/${currFolder}/${encodedTrack}`;
    console.log("playMusic: setting source to", currentSong.src);

    if (!pause) {
        currentSong.play().catch(err => {
            console.warn("playMusic: play() failed (maybe autoplay blocked):", err);
        });
        if (playBtn) playBtn.src = "img/pause.svg";
    }
    const infoNode = document.querySelector(".songinfo");
    if (infoNode) infoNode.innerHTML = decodeURI(track);
    const timeNode = document.querySelector(".songtime");
    if (timeNode) timeNode.innerHTML = "00:00 / 00:00";
};

async function displayAlbums() {
    console.log("displayAlbums: scanning /songs/ for album folders");
    const cardContainer = document.querySelector(".cardContainer");
    if (!cardContainer) {
        console.error("displayAlbums: .cardContainer not found");
        return;
    }
    cardContainer.innerHTML = "";

    try {
        const res = await fetch("/songs/");
        if (!res.ok) {
            console.warn("displayAlbums: fetch /songs/ returned", res.status);
            // early return: we can't discover album folders without directory listing
            cardContainer.innerHTML = `<div style="color:#fff; padding:10px;">Unable to list albums. Make sure you run a local server and directory listing is enabled at /songs/</div>`;
            return;
        }
        const text = await res.text();
        const div = document.createElement("div");
        div.innerHTML = text;
        const anchors = Array.from(div.getElementsByTagName("a"));

        // dedupe folder names
        const folders = new Set();
        for (const a of anchors) {
            const rawHref = a.getAttribute("href") || a.href;
            let url;
            try {
                url = new URL(rawHref, window.location.origin + "/songs/");
            } catch (err) {
                continue;
            }
            // get path parts: "/songs/dearcomrade/" -> ["songs","dearcomrade"]
            const parts = url.pathname.split("/").filter(Boolean);
            let folderName = null;
            if (parts.length >= 2 && parts[0] === "songs") {
                folderName = parts[1]; // typical case
            } else if (parts.length >= 1) {
                // fallback: last part
                folderName = parts[parts.length - 1];
            }
            if (folderName && !folderName.includes(".")) { // skip files like cover.jpeg/.htaccess
                folders.add(folderName);
            }
        }

        if (!folders.size) {
            console.warn("displayAlbums: no folders detected under /songs/");
            cardContainer.innerHTML = `<div style="color:#fff; padding:10px;">No album folders found under /songs/ (directory listing returned no folders)</div>`;
            return;
        }

        // create cards
        for (const folder of folders) {
            // attempt to fetch info.json inside that folder
            let title = folder;
            let description = "";
            try {
                const infoRes = await fetch(`/songs/${folder}/info.json`);
                if (infoRes.ok) {
                    const info = await infoRes.json();
                    title = info.title || title;
                    description = info.description || "";
                } else {
                    console.info(`displayAlbums: no info.json for /songs/${folder}/ (status ${infoRes.status})`);
                }
            } catch (err) {
                console.info(`displayAlbums: fetch /songs/${folder}/info.json failed`, err);
            }

            // create card element
            const card = document.createElement("div");
            card.className = "card";
            card.dataset.folder = `songs/${folder}`;
            card.innerHTML = `
                <div class="play">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none"
                        xmlns="http://www.w3.org/2000/svg">
                        <path d="M5 20V4L19 12L5 20Z" stroke="#141B34" fill="#000" stroke-width="1.5"
                            stroke-linejoin="round" />
                    </svg>
                </div>
                <img src="/songs/${folder}/cover.jpeg" alt="">
                <h2>${title}</h2>
                <p>${description}</p>
            `;
            cardContainer.appendChild(card);

            card.addEventListener("click", async (ev) => {
                console.log("Album clicked:", card.dataset.folder);
                const foundSongs = await getSongs(card.dataset.folder);
                if (foundSongs && foundSongs.length) playMusic(foundSongs[0]);
            });
        }

        console.log("displayAlbums: created", folders.size, "cards");
    } catch (err) {
        console.error("displayAlbums: error fetching /songs/:", err);
        cardContainer.innerHTML = `<div style="color:#fff; padding:10px;">Error loading albums. See console for details.</div>`;
    }
}

/* ---- DOM elements we use; explicit selection is more reliable than relying on global id variables ---- */
const playBtn = document.getElementById("play");
const previousBtn = document.getElementById("previous");
const nextBtn = document.getElementById("next");
const seekbar = document.querySelector(".seekbar");
const rangeInput = document.querySelector(".range input");

async function main() {
    console.log("main: starting");

    // initial load: try a commonly used folder (if exists)
    await getSongs("songs/dearcomrade");
    if (songs && songs.length) playMusic(songs[0], true);

    // display album cards
    await displayAlbums();

    // play/pause
    if (playBtn) {
        playBtn.addEventListener("click", () => {
            if (currentSong.paused) {
                currentSong.play().catch(e => console.warn("play() blocked:", e));
                playBtn.src = "img/pause.svg";
            } else {
                currentSong.pause();
                playBtn.src = "img/play.svg";
            }
        });
    } else {
        console.warn("main: #play not found");
    }

    // timeupdate
    currentSong.addEventListener("timeupdate", () => {
        const timeNode = document.querySelector(".songtime");
        if (timeNode) {
            timeNode.innerHTML = `${secondsToMinutesSeconds(currentSong.currentTime)} / ${secondsToMinutesSeconds(currentSong.duration)}`;
        }
        const rounded = document.querySelector(".rounded");
        if (rounded && currentSong.duration && !isNaN(currentSong.duration)) {
            const percent = (currentSong.currentTime / currentSong.duration) * 100;
            rounded.style.left = `${percent}%`;
        }
    });

    // seekbar click (use currentTarget for correct width)
    if (seekbar) {
        seekbar.addEventListener("click", (e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            const percent = (e.offsetX / rect.width) * 100;
            const rounded = document.querySelector(".rounded");
            if (rounded) rounded.style.left = percent + "%";
            if (currentSong.duration && !isNaN(currentSong.duration)) {
                currentSong.currentTime = (currentSong.duration * percent) / 100;
            }
        });
    }

    // previous / next
    if (previousBtn) {
        previousBtn.addEventListener("click", () => {
            currentSong.pause();
            const currFile = decodeURIComponent(currentSong.src.split("/").pop());
            const idx = songs.indexOf(currFile);
            console.log("previous clicked: current index", idx);
            if (idx > 0) playMusic(songs[idx - 1]);
        });
    }

    if (nextBtn) {
        nextBtn.addEventListener("click", () => {
            currentSong.pause();
            const currFile = decodeURIComponent(currentSong.src.split("/").pop());
            const idx = songs.indexOf(currFile);
            console.log("next clicked: current index", idx);
            if (idx >= 0 && idx < songs.length - 1) playMusic(songs[idx + 1]);
        });
    }

    // volume
    if (rangeInput) {
        rangeInput.addEventListener("input", (e) => {
            const vol = parseInt(e.target.value) / 100;
            currentSong.volume = vol;
            const volImg = document.querySelector(".volume>img");
            if (volImg) volImg.src = vol > 0 ? "img/volume.svg" : "img/mute.svg";
        });
    }

    // mute/unmute image click
    const volImg = document.querySelector(".volume>img");
    if (volImg) {
        volImg.addEventListener("click", (e) => {
            if ((e.target.src || "").includes("volume.svg")) {
                e.target.src = "img/mute.svg";
                currentSong.volume = 0;
                if (rangeInput) rangeInput.value = 0;
            } else {
                e.target.src = "img/volume.svg";
                currentSong.volume = 0.5;
                if (rangeInput) rangeInput.value = 50;
            }
        });
    }

    // hamburger & close behaviour
    const hamburger = document.querySelector(".hamburger");
    const closeBtn = document.querySelector(".close");
    if (hamburger) hamburger.addEventListener("click", () => document.querySelector(".left").style.left = "0");
    if (closeBtn) closeBtn.addEventListener("click", () => document.querySelector(".left").style.left = "-100%");

    console.log("main: ready");
}

main().catch(err => console.error("main: uncaught error", err));
