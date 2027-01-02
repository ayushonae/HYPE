
console.log("HYPE JS is working");

// ==========================================
// 1. GET HTML ELEMENTS
// ==========================================

const container = document.getElementById("for-you");
const forYouStatus = document.getElementById("for-you-status");

const exploreOverlay = document.getElementById("explore-overlay");
const exploreImage = document.getElementById("explore-image");
const exploreTitle = document.getElementById("explore-title");
const exploreDescription = document.getElementById("explore-description");
const exploreReadMore = document.getElementById("explore-read-more");
const exploreRating = document.getElementById("explore-rating");
const exploreEpisodes = document.getElementById("explore-episodes");
const exploreGenres = document.getElementById("explore-genres");

const exploreButton = document.querySelector(".featured button");
const closeExplore = document.getElementById("close-explore");
const addToWatchlistButton = document.querySelector(".primary-action");

const watchlistContainer = document.getElementById("watchlist-container");
const emptyWatchlist = document.getElementById("empty-watchlist");

const watchlistToast = document.getElementById("watchlist-toast");
const undoButton = document.getElementById("undo-remove");

const featuredTitle = document.getElementById("featured-title");
const featuredDescription = document.getElementById("featured-description");
const featuredImage = document.getElementById("featured-image");

let removedAnime = null;
let removedIndex = -1;
let toastTimeout;

let selectedAnime = null;
let todayPickAnime = null;
let recommendationAnimeList = [];

// Reset the Explore description whenever a different anime is opened.
function setExploreDescription(description) {
  const temporaryElement = document.createElement("div");
  temporaryElement.innerHTML = description || "No description available.";

  exploreDescription.textContent =
    temporaryElement.textContent || "No description available.";

  exploreDescription.classList.remove("expanded");
  exploreReadMore.textContent = "Read more ↓";
  exploreReadMore.setAttribute("aria-expanded", "false");

  requestAnimationFrame(() => {
    const isOverflowing =
      exploreDescription.scrollHeight > exploreDescription.clientHeight + 1;

    exploreReadMore.hidden = !isOverflowing;
  });
}

// ==========================================
// 2. TODAY'S PICK
// ==========================================

function renderTodaysPick(animeList) {
  const todayPickCard = document.getElementById("today-pick-card");
  const todayPickStatus = document.getElementById("today-pick-status");

  const todayPickImage = document.getElementById("today-pick-image");
  const todayPickTitle = document.getElementById("today-pick-title");
  const todayPickDescription = document.getElementById(
    "today-pick-description",
  );
  const todayPickRating = document.getElementById("today-pick-rating");
  const todayPickEpisodes = document.getElementById("today-pick-episodes");
  const todayPickGenres = document.getElementById("today-pick-genres");

  if (!animeList || animeList.length === 0) return;

  const now = new Date();
  const startOfYear = new Date(now.getFullYear(), 0, 0);

  const dayOfYear = Math.floor((now - startOfYear) / (1000 * 60 * 60 * 24));

  const pickIndex = (dayOfYear - 1) % animeList.length;

  todayPickAnime = animeList[pickIndex];

  todayPickImage.src = todayPickAnime.coverImage.large;
  todayPickImage.alt = getDisplayTitle(todayPickAnime);

  todayPickTitle.textContent = getDisplayTitle(todayPickAnime);

  const temporaryElement = document.createElement("div");

  temporaryElement.innerHTML =
    todayPickAnime.description || "No description available.";

  todayPickDescription.textContent =
    temporaryElement.textContent || "No description available.";

  todayPickRating.textContent = todayPickAnime.averageScore
    ? `⭐ ${(todayPickAnime.averageScore / 10).toFixed(1)}`
    : "⭐ N/A";

  todayPickEpisodes.textContent = todayPickAnime.episodes
    ? `${todayPickAnime.episodes} Episodes`
    : "Episodes TBA";

  todayPickGenres.innerHTML = "";

  todayPickAnime.genres.forEach((genre) => {
    const genreTag = document.createElement("span");
    genreTag.textContent = genre;
    todayPickGenres.appendChild(genreTag);
  });

  todayPickStatus.style.display = "none";
  todayPickCard.hidden = false;
}

// ==========================================
// 3. GLOBAL ANIME TITLE LANGUAGE
// ==========================================

let titleLanguage = localStorage.getItem("hype-title-language") || "english";

function getDisplayTitle(animeItem) {
  if (!animeItem) return "Unknown title";

  const englishTitle =
    animeItem.englishTitle ||
    animeItem.title?.english ||
    animeItem.titleEnglish;

  const romajiTitle =
    animeItem.romajiTitle ||
    animeItem.title?.romaji ||
    animeItem.titleRomaji ||
    animeItem.title;

  if (titleLanguage === "english") {
    return englishTitle || romajiTitle || "Unknown title";
  }

  return romajiTitle || englishTitle || "Unknown title";
}

function updateTitleLanguageUI() {
  const toggle = document.getElementById("title-language-toggle");

  if (toggle) {
    toggle.textContent = "ENG / JAP";

    toggle.setAttribute("aria-pressed", String(titleLanguage === "romaji"));

    toggle.title =
      titleLanguage === "english"
        ? "Switch to Japanese titles"
        : "Switch to English titles";
  }

  if (typeof anime !== "undefined" && anime[0] && featuredTitle) {
    featuredTitle.textContent = getDisplayTitle(anime[0]);
  }

  // Re-render Watchlist and Continue Watching.
  if (typeof renderWatchlist === "function") {
    renderWatchlist();
  }

  // Rebuild For You cards using the selected title language.
  if (recommendationAnimeList.length > 0) {
    buildRecommendations(recommendationAnimeList);
  }

  // Update Today's Pick.
  if (todayPickAnime) {
    const todayTitle = document.getElementById("today-pick-title");

    if (todayTitle) {
      todayTitle.textContent = getDisplayTitle(todayPickAnime);
    }
  }

  // Update Explore panel if it is currently open.
  if (selectedAnime && exploreOverlay.classList.contains("active")) {
    exploreTitle.textContent = getDisplayTitle(selectedAnime);
  }
}

const titleLanguageToggle = document.getElementById("title-language-toggle");

if (titleLanguageToggle) {
  titleLanguageToggle.addEventListener("click", () => {
    titleLanguage = titleLanguage === "english" ? "romaji" : "english";

    localStorage.setItem("hype-title-language", titleLanguage);

    updateTitleLanguageUI();
  });
}

// ==========================================
// 4. WATCHLIST STORAGE
// ==========================================

let watchlist = JSON.parse(localStorage.getItem("hype-watchlist")) || [];

watchlist = watchlist.map((anime) => ({
  ...anime,
  status: anime.status || "Plan to Watch",
  progress: Number(anime.progress) || 0,
}));

localStorage.setItem("hype-watchlist", JSON.stringify(watchlist));

let currentWatchlistFilter = "All";

// ==========================================
// 5. SMART FOR YOU RECOMMENDATIONS V2
// ==========================================

const RECOMMENDATION_COUNT = 10;
const FAMILIAR_RATIO = 0.8;
const DISMISSED_STORAGE_KEY = "hype-dismissed-recommendations";

let dismissedRecommendationIds = new Set(
  JSON.parse(localStorage.getItem(DISMISSED_STORAGE_KEY) || "[]").map(Number),
);

// Status weights shape the user's genre profile.
// Dropped anime are intentionally not treated as positive preferences.
const STATUS_GENRE_WEIGHTS = {
  Watching: 3,
  Completed: 2.5,
  "Plan to Watch": 1,
  Dropped: 0,
};

function getPreferredGenres() {
  const genreWeights = {};

  watchlist.forEach((anime) => {
    const weight = STATUS_GENRE_WEIGHTS[anime.status] ?? 0;
    if (weight <= 0) return;

    (anime.genres || []).forEach((genre) => {
      genreWeights[genre] = (genreWeights[genre] || 0) + weight;
    });
  });

  return genreWeights;
}

function dismissRecommendation(animeId) {
  dismissedRecommendationIds.add(Number(animeId));

  localStorage.setItem(
    DISMISSED_STORAGE_KEY,
    JSON.stringify([...dismissedRecommendationIds]),
  );

  buildRecommendations(recommendationAnimeList);
}

function scoreRecommendation(item, preferredGenres) {
  const genres = item.genres || [];
  const matchingGenres = genres.filter((genre) => preferredGenres[genre]);

  const genreScore = matchingGenres.reduce(
    (total, genre) => total + preferredGenres[genre],
    0,
  );

  const totalPreferenceWeight = Object.values(preferredGenres).reduce(
    (total, weight) => total + weight,
    0,
  );

  const genreMatch = totalPreferenceWeight
    ? genreScore / totalPreferenceWeight
    : 0;

  // AniList averageScore is a general quality signal, not a personal rating.
  const qualityScore = (Number(item.averageScore) || 0) / 100;

  return {
    item,
    matchingGenres,
    genreScore,
    matchCount: matchingGenres.length,
    genreMatch,
    qualityScore,
  };
}

// ==========================================
// OPEN ANIME EXPLORE
// ==========================================

function openAnimeExplore(item) {
  selectedAnime = {
    id: item.id,
    title: getDisplayTitle(item),
    englishTitle: item.title?.english,
    romajiTitle: item.title?.romaji,
    image: item.coverImage.large,
    rating: item.averageScore,
    episodes: item.episodes,
    genres: item.genres || [],
  };

  exploreImage.src = item.coverImage.large;
  exploreImage.alt = getDisplayTitle(item);

  exploreTitle.textContent = getDisplayTitle(item);

  setExploreDescription(item.description);

  exploreRating.textContent = `⭐ ${
    item.averageScore ? (item.averageScore / 10).toFixed(1) : "N/A"
  }`;

  exploreEpisodes.textContent = item.episodes ?? "Episodes TBA";

  exploreGenres.innerHTML = "";

  (item.genres || []).forEach((genre) => {
    const genreTag = document.createElement("span");

    genreTag.textContent = genre;

    exploreGenres.appendChild(genreTag);
  });

  const alreadyAdded = watchlist.some((anime) => anime.id === selectedAnime.id);

  addToWatchlistButton.textContent = alreadyAdded
    ? "Remove from Watchlist"
    : "Add to Watchlist";

  addToWatchlistButton.disabled = false;

  exploreOverlay.classList.add("active");
}

// ==========================================
// CREATE FOR YOU CARD
// ==========================================

function createForYouCard(item, recommendationType) {
  const card = document.createElement("article");
  card.classList.add("content-card");

  const labels = {
    familiar: "FOR YOUR TASTE",
    explore: "DISCOVER SOMETHING NEW",
    popular: "POPULAR PICK",
  };

  const typeLabel = labels[recommendationType] || "RECOMMENDED";

  card.innerHTML = `
    <div class="poster">
      <img src="${item.coverImage.large}" alt="${getDisplayTitle(item)}">
    </div>

    <div class="card-info">
      <h3>${getDisplayTitle(item)}</h3>

      <p class="recommendation-label">${typeLabel}</p>

      <div class="anime-meta">
        <span>⭐ ${item.averageScore ? (item.averageScore / 10).toFixed(1) : "N/A"}</span>
        <span>${item.episodes ?? "Episodes TBA"} Episodes</span>
      </div>

      <button
        class="not-interested-button"
        type="button"
        aria-label="Not interested in ${getDisplayTitle(item)}"
      >
        Not interested
      </button>
    </div>
  `;

  card.addEventListener("click", () => {
    openAnimeExplore(item);
  });

  card.querySelector(".not-interested-button").addEventListener("click", (event) => {
    event.stopPropagation();
    dismissRecommendation(item.id);
  });

  container.appendChild(card);
}

// ==========================================
// BUILD RECOMMENDATIONS V2
// ==========================================

function buildRecommendations(animeList) {
  if (!container || !forYouStatus) return;

  const preferredGenres = getPreferredGenres();

  const savedAnimeIds = new Set(watchlist.map((anime) => Number(anime.id)));

  const candidates = (animeList || []).filter((item) => {
    const id = Number(item.id);

    return (
      !savedAnimeIds.has(id) &&
      !dismissedRecommendationIds.has(id) &&
      item.coverImage?.large
    );
  });

  const scoredCandidates = candidates.map((item) =>
    scoreRecommendation(item, preferredGenres),
  );

  const hasPreferences = Object.keys(preferredGenres).length > 0;

  container.innerHTML = "";

  // If the user has no positive Watchlist preferences, show highly rated picks.
  if (!hasPreferences) {
    const popularPicks = [...scoredCandidates]
      .sort(
        (a, b) =>
          b.qualityScore - a.qualityScore ||
          (b.item.popularity || 0) - (a.item.popularity || 0),
      )
      .slice(0, RECOMMENDATION_COUNT);

    popularPicks.forEach((candidate) => {
      createForYouCard(candidate.item, "popular");
    });

    forYouStatus.textContent = popularPicks.length
      ? "Add anime to your Watchlist and HYPE will learn what you like. Choose Not interested to hide a recommendation."
      : "No recommendations left in this batch. Try again later.";

    forYouStatus.style.display = "block";
    updateCarouselButtons();
    return;
  }

  // Familiar picks must have at least one preferred genre.
  const familiar = scoredCandidates
    .filter((candidate) => candidate.matchCount > 0)
    .sort(
      (a, b) =>
        b.genreScore - a.genreScore ||
        b.matchCount - a.matchCount ||
        b.qualityScore - a.qualityScore,
    );

  // Exploration picks deliberately have no overlap with the current genre profile.
  const exploratory = scoredCandidates
    .filter((candidate) => candidate.matchCount === 0)
    .sort(
      (a, b) =>
        b.qualityScore - a.qualityScore ||
        (b.item.popularity || 0) - (a.item.popularity || 0),
    );

  const familiarTarget = Math.round(RECOMMENDATION_COUNT * FAMILIAR_RATIO);
  const explorationTarget = RECOMMENDATION_COUNT - familiarTarget;

  const selectedFamiliar = familiar.slice(0, familiarTarget);
  const selectedIds = new Set(
    selectedFamiliar.map((candidate) => Number(candidate.item.id)),
  );

  const selectedExploratory = exploratory
    .filter((candidate) => !selectedIds.has(Number(candidate.item.id)))
    .slice(0, explorationTarget);

  // If the API batch doesn't contain enough zero-overlap titles, fill remaining
  // slots with the next best familiar titles instead of showing fewer cards.
  const remainingSlots =
    RECOMMENDATION_COUNT -
    selectedFamiliar.length -
    selectedExploratory.length;

  const extraFamiliar = familiar
    .filter((candidate) => !selectedIds.has(Number(candidate.item.id)))
    .slice(0, Math.max(0, remainingSlots));

  const finalRecommendations = [
    ...selectedFamiliar.map((candidate) => ({
      ...candidate,
      type: "familiar",
    })),
    ...selectedExploratory.map((candidate) => ({
      ...candidate,
      type: "explore",
    })),
    ...extraFamiliar.map((candidate) => ({
      ...candidate,
      type: "familiar",
    })),
  ];

  // Interleave familiar and exploration cards to make the mix visible.
  const familiarPicks = finalRecommendations.filter(
    (candidate) => candidate.type === "familiar",
  );
  const explorationPicks = finalRecommendations.filter(
    (candidate) => candidate.type === "explore",
  );

  let familiarIndex = 0;
  let explorationIndex = 0;

  while (
    familiarIndex < familiarPicks.length ||
    explorationIndex < explorationPicks.length
  ) {
    if (familiarIndex < familiarPicks.length) {
      createForYouCard(familiarPicks[familiarIndex++].item, "familiar");
    }

    if (explorationIndex < explorationPicks.length) {
      createForYouCard(explorationPicks[explorationIndex++].item, "explore");
    }
  }

  if (finalRecommendations.length === 0) {
    forYouStatus.textContent =
      "No new recommendations found. Add more anime or clear some dismissed picks.";
    forYouStatus.style.display = "block";
  } else {
    forYouStatus.style.display = "none";
  }

  updateCarouselButtons();

  console.log("HYPE Recommendation V2 Breakdown:", {
    familiar: familiarPicks.length,
    exploration: explorationPicks.length,
    dismissed: dismissedRecommendationIds.size,
    total: finalRecommendations.length,
  });
}

// ==========================================
// FETCH RECOMMENDATION DATA FROM ANILIST
// ==========================================

const recommendationQuery = `
  query {
    Page(page: 1, perPage: 50) {
      media(type: ANIME, sort: POPULARITY_DESC) {
        id
        title {
          english
          romaji
        }
        coverImage {
          large
        }
        description
        episodes
        averageScore
        popularity
        genres
      }
    }
  }
`;

fetch("https://graphql.anilist.co", {
  method: "POST",

  headers: {
    "Content-Type": "application/json",
  },

  body: JSON.stringify({
    query: recommendationQuery,
  }),
})
  .then((response) => {
    if (!response.ok) {
      throw new Error(`HTTP Error: ${response.status}`);
    }

    return response.json();
  })
  .then((data) => {
    if (data.errors) {
      throw new Error(data.errors[0].message);
    }

    // Store the fetched list so we can rebuild cards on language change.
    recommendationAnimeList = data.data.Page.media || [];

    buildRecommendations(recommendationAnimeList);
  })
  .catch((error) => {
    console.error("For You Recommendations Error:", error);

    forYouStatus.textContent =
      "Couldn't load recommendations. Please try again.";

    forYouStatus.style.display = "block";
  });

// ==========================================
// 6. TEMPORARY FEATURED ANIME DATA
// ==========================================

const anime = [
  {
    id: 21,
    title: "One Piece",
    image: null,
    episode: 1120,
    rating: 91,
    progress: 65,

    description:
      "The journey of Monkey D. Luffy and his crew as they search for the legendary One Piece.",

    episodes: "1120+ Episodes",

    genres: ["Action", "Adventure"],
  },

  {
    title: "Jujutsu Kaisen",
    episode: 48,
    rating: 88,
    progress: 40,

    description:
      "A world where cursed energy and supernatural battles shape the lives of powerful sorcerers.",

    episodes: "48 Episodes",

    genres: ["Action", "Fantasy"],
  },

  {
    title: "Attack on Titan",
    episode: 87,
    rating: 90,
    progress: 82,

    description:
      "Humanity fights for survival against mysterious giants beyond the walls.",

    episodes: "87 Episodes",

    genres: ["Action", "Drama"],
  },
];

// ==========================================
// 7. FETCH DYNAMIC FEATURED ANIME
// ==========================================

fetch("https://graphql.anilist.co", {
  method: "POST",

  headers: {
    "Content-Type": "application/json",
  },

  body: JSON.stringify({
    query: `
      query {
        Page(perPage: 10) {
          media(type: ANIME, sort: POPULARITY_DESC) {
            id
            title {
              english
              romaji
            }
            coverImage {
              large
            }
            bannerImage
            description
            episodes
            averageScore
            genres
          }
        }
      }
    `,
  }),
})
  .then((response) => {
    if (!response.ok) {
      throw new Error(`HTTP Error: ${response.status}`);
    }

    return response.json();
  })
  .then((data) => {
    if (data.errors) {
      throw new Error(data.errors[0].message);
    }

    const featuredAnimeList = data.data.Page.media;

    if (!featuredAnimeList || featuredAnimeList.length === 0) {
      throw new Error("No featured anime found.");
    }

    renderTodaysPick(featuredAnimeList);

    // ==========================================
    // TODAY'S PICK EXPLORE BUTTON
    // ==========================================

    document
      .getElementById("today-pick-explore")
      .addEventListener("click", () => {
        if (!todayPickAnime) return;

        const item = todayPickAnime;

        selectedAnime = {
          id: item.id,
          title: getDisplayTitle(item),
          englishTitle: item.title.english,
          romajiTitle: item.title.romaji,
          image: item.coverImage.large,
          rating: item.averageScore,
          episodes: item.episodes,
          genres: item.genres,
        };

        exploreImage.src = item.coverImage.large;
        exploreImage.alt = getDisplayTitle(item);

        exploreTitle.textContent = getDisplayTitle(item);

        setExploreDescription(item.description);

        exploreRating.textContent = item.averageScore
          ? `⭐ ${(item.averageScore / 10).toFixed(1)}`
          : "⭐ N/A";

        exploreEpisodes.textContent = item.episodes ?? "Episodes TBA";

        exploreGenres.innerHTML = "";

        item.genres.forEach((genre) => {
          const genreTag = document.createElement("span");

          genreTag.textContent = genre;

          exploreGenres.appendChild(genreTag);
        });

        const alreadyAdded = watchlist.some(
          (anime) => anime.id === selectedAnime.id,
        );

        addToWatchlistButton.textContent = alreadyAdded
          ? "Remove from Watchlist"
          : "Add to Watchlist";

        addToWatchlistButton.disabled = false;

        exploreOverlay.classList.add("active");
      });

    // ==========================================
    // SELECT A RANDOM ANIME
    // ==========================================

    const randomIndex = Math.floor(Math.random() * featuredAnimeList.length);

    const featuredData = featuredAnimeList[randomIndex];

    // ==========================================
    // UPDATE FEATURED ANIME DATA
    // ==========================================

    anime[0] = {
      id: featuredData.id,
      title: getDisplayTitle(featuredData),
      englishTitle: featuredData.title.english,
      romajiTitle: featuredData.title.romaji,

      image: featuredData.coverImage.large,

      bannerImage: featuredData.bannerImage || featuredData.coverImage.large,

      episode: 0,

      rating: featuredData.averageScore,

      progress: 0,

      description: featuredData.description
        ? featuredData.description.replace(/<[^>]*>/g, "")
        : "No description available.",

      episodes: featuredData.episodes
        ? `${featuredData.episodes} Episodes`
        : "Episodes TBA",

      genres: featuredData.genres,
    };

    // ==========================================
    // UPDATE FEATURED HOMEPAGE CONTENT
    // ==========================================

    featuredTitle.textContent = getDisplayTitle(anime[0]);

    featuredDescription.textContent = anime[0].description;

    featuredImage.src = anime[0].bannerImage;
    featuredImage.alt = getDisplayTitle(anime[0]);

    document.getElementById("featured-rating").textContent = anime[0].rating
      ? `⭐ ${(anime[0].rating / 10).toFixed(1)}`
      : "⭐ N/A";

    document.getElementById("featured-episodes").textContent =
      anime[0].episodes;

    const featuredGenres = document.getElementById("featured-genres");

    featuredGenres.innerHTML = "";

    anime[0].genres.forEach((genre) => {
      const genreTag = document.createElement("span");

      genreTag.textContent = genre;

      featuredGenres.appendChild(genreTag);
    });

    // ==========================================
    // SYNCHRONIZE SELECTED ANIME
    // ==========================================

    if (selectedAnime?.id === featuredData.id) {
      selectedAnime.image = featuredData.coverImage.large;

      exploreImage.src = featuredData.coverImage.large;
    }

    // ==========================================
    // SYNCHRONIZE WATCHLIST POSTER
    // ==========================================

    const watchlistAnime = watchlist.find(
      (item) => item.id === featuredData.id,
    );

    if (watchlistAnime) {
      watchlistAnime.image = featuredData.coverImage.large;

      localStorage.setItem("hype-watchlist", JSON.stringify(watchlist));

      renderWatchlist();
    }
  })
  .catch((error) => {
    console.error("Featured Anime API Error:", error);
  });

// ==========================================
// 8. FEATURED SECTION
// ==========================================

// Wait for AniList to provide the featured anime.
// Initial loading text is already present in HTML.

// ==========================================
// 9. FEATURED EXPLORE BUTTON
// ==========================================

exploreButton.addEventListener("click", () => {
  const featured = anime[0];

  selectedAnime = {
    id: featured.id,
    title: getDisplayTitle(featured),
    englishTitle: featured.englishTitle,
    romajiTitle: featured.romajiTitle,
    image: featured.image,
    rating: featured.rating,
    episodes: featured.episodes,
    genres: featured.genres,
  };

  exploreTitle.textContent = getDisplayTitle(featured);

  setExploreDescription(featured.description);

  exploreImage.src = featured.image || "";

  exploreImage.alt = getDisplayTitle(featured);

  exploreRating.textContent = `⭐ ${
    featured.rating ? (featured.rating / 10).toFixed(1) : "N/A"
  }`;

  exploreEpisodes.textContent = featured.episodes;

  exploreGenres.innerHTML = "";

  featured.genres.forEach((genre) => {
    const genreTag = document.createElement("span");

    genreTag.textContent = genre;

    exploreGenres.appendChild(genreTag);
  });

  const alreadyAdded = watchlist.some((item) => item.id === selectedAnime.id);

  addToWatchlistButton.textContent = alreadyAdded
    ? "Remove from Watchlist"
    : "Add to Watchlist";

  addToWatchlistButton.disabled = false;

  exploreOverlay.classList.add("active");
});

// ==========================================
// 10. CLOSE EXPLORE PANEL
// ==========================================

closeExplore.addEventListener("click", () => {
  exploreOverlay.classList.remove("active");
});

exploreReadMore.addEventListener("click", () => {
  const isExpanded = exploreDescription.classList.toggle("expanded");

  exploreReadMore.textContent = isExpanded ? "Show less ↑" : "Read more ↓";

  exploreReadMore.setAttribute("aria-expanded", String(isExpanded));
});

// ==========================================
// 11. ADD / REMOVE FROM WATCHLIST
// ==========================================

addToWatchlistButton.addEventListener("click", () => {
  if (!selectedAnime) return;

  const existingIndex = watchlist.findIndex(
    (item) => item.id === selectedAnime.id,
  );

  if (existingIndex !== -1) {
    watchlist.splice(existingIndex, 1);

    addToWatchlistButton.textContent = "Add to Watchlist";
  } else {
    watchlist.push({
      ...selectedAnime,
      status: "Plan to Watch",
      progress: 0,
    });

    addToWatchlistButton.textContent = "Remove from Watchlist";
  }

  localStorage.setItem("hype-watchlist", JSON.stringify(watchlist));

  renderWatchlist();
  if (recommendationAnimeList.length > 0) buildRecommendations(recommendationAnimeList);
});

// ==========================================
// 12. WATCHLIST STATISTICS
// ==========================================

function renderWatchlistStats() {
  const counts = {
    total: watchlist.length,
    watching: 0,
    completed: 0,
    plan: 0,
    dropped: 0,
  };

  watchlist.forEach((item) => {
    switch (item.status || "Plan to Watch") {
      case "Watching":
        counts.watching++;
        break;

      case "Completed":
        counts.completed++;
        break;

      case "Dropped":
        counts.dropped++;
        break;

      case "Plan to Watch":
      default:
        counts.plan++;
        break;
    }
  });

  document.getElementById("stat-total").textContent = counts.total;

  document.getElementById("stat-watching").textContent = counts.watching;

  document.getElementById("stat-completed").textContent = counts.completed;

  document.getElementById("stat-plan").textContent = counts.plan;

  document.getElementById("stat-dropped").textContent = counts.dropped;
}

// ==========================================
// 13. RENDER WATCHLIST
// ==========================================

function renderWatchlist() {
  // Keep statistics and homepage section synchronized.
  renderWatchlistStats();

  renderContinueWatching();

  watchlistContainer.innerHTML = "";

  const filteredWatchlist =
    currentWatchlistFilter === "All"
      ? watchlist
      : watchlist.filter((item) => item.status === currentWatchlistFilter);

  if (filteredWatchlist.length === 0) {
    emptyWatchlist.textContent =
      watchlist.length === 0
        ? "Your watchlist is empty. Explore something new!"
        : "No anime found in this category.";

    emptyWatchlist.classList.add("active");

    return;
  }

  emptyWatchlist.classList.remove("active");

  emptyWatchlist.textContent =
    "Your watchlist is empty. Explore something new!";

  filteredWatchlist.forEach((item) => {
    item.status = item.status || "Plan to Watch";

    item.progress = Number(item.progress) || 0;

    const totalEpisodes = parseInt(item.episodes, 10);

    const hasEpisodeCount = Number.isFinite(totalEpisodes) && totalEpisodes > 0;

    if (hasEpisodeCount) {
      item.progress = Math.min(item.progress, totalEpisodes);
    }

    const percentage = hasEpisodeCount
      ? Math.min((item.progress / totalEpisodes) * 100, 100)
      : 0;

    const card = document.createElement("article");

    card.classList.add("content-card");

    card.innerHTML = `
      <div class="poster">
        <img
          src="${item.image || ""}"
          alt="${getDisplayTitle(item)}"
        >
      </div>

      <div class="card-info">
        <h3>${getDisplayTitle(item)}</h3>

        <div class="anime-meta">
          <span>
            ⭐ ${item.rating ? (item.rating / 10).toFixed(1) : "N/A"}
          </span>

          <span>
            ${item.episodes ?? "Episodes TBA"}
          </span>
        </div>

        <label
          class="watch-status-label"
          for="status-${item.id}"
        >
          Watch Status
        </label>

        <select
          class="watch-status-select"
          id="status-${item.id}"
          data-anime-id="${item.id}"
        >
          <option
            value="Plan to Watch"
            ${item.status === "Plan to Watch" ? "selected" : ""}
          >
            Plan to Watch
          </option>

          <option
            value="Watching"
            ${item.status === "Watching" ? "selected" : ""}
          >
            Watching
          </option>

          <option
            value="Completed"
            ${item.status === "Completed" ? "selected" : ""}
          >
            Completed
          </option>

          <option
            value="Dropped"
            ${item.status === "Dropped" ? "selected" : ""}
          >
            Dropped
          </option>
        </select>

        <div class="episode-progress">
          <div class="episode-progress-heading">
            <span>Episode Progress</span>

            <span class="episode-count">
              ${item.progress} /
              ${hasEpisodeCount ? totalEpisodes : "TBA"}
            </span>
          </div>

          <div class="progress-track">
            <div
              class="progress-fill"
              style="width: ${percentage}%"
            ></div>
          </div>

          <div class="episode-controls">
            <button
              class="episode-btn decrease-episode"
              type="button"
              aria-label="Decrease episode progress"
              ${item.progress <= 0 ? "disabled" : ""}
            >
              −
            </button>

            <span>Episodes watched</span>

            <button
              class="episode-btn increase-episode"
              type="button"
              aria-label="Increase episode progress"
              ${
                hasEpisodeCount && item.progress >= totalEpisodes
                  ? "disabled"
                  : ""
              }
            >
              +
            </button>
          </div>
        </div>

        <button
          class="remove-watchlist"
          type="button"
        >
          <i data-lucide="trash-2"></i>
          <span>Remove</span>
        </button>
      </div>
    `;

    // ==========================================
    // UPDATE WATCH STATUS
    // ==========================================

    const statusSelect = card.querySelector(".watch-status-select");

    statusSelect.addEventListener("change", (event) => {
      item.status = event.target.value;

      localStorage.setItem("hype-watchlist", JSON.stringify(watchlist));

      renderWatchlist();
      if (recommendationAnimeList.length > 0) {
        buildRecommendations(recommendationAnimeList);
      }
    });

    // ==========================================
    // UPDATE EPISODE PROGRESS
    // ==========================================

    const updateProgress = (change) => {
      const newProgress = item.progress + change;

      if (newProgress < 0) return;

      if (hasEpisodeCount && newProgress > totalEpisodes) {
        return;
      }

      item.progress = newProgress;

      if (hasEpisodeCount && item.progress === totalEpisodes) {
        item.status = "Completed";
      } else if (item.status === "Completed") {
        item.status = "Watching";
      }

      localStorage.setItem("hype-watchlist", JSON.stringify(watchlist));

      renderWatchlist();
      if (recommendationAnimeList.length > 0) {
        buildRecommendations(recommendationAnimeList);
      }
    };

    card.querySelector(".increase-episode").addEventListener("click", () => {
      updateProgress(1);
    });

    card.querySelector(".decrease-episode").addEventListener("click", () => {
      updateProgress(-1);
    });

    // ==========================================
    // REMOVE ANIME FROM WATCHLIST
    // ==========================================

    const removeButton = card.querySelector(".remove-watchlist");

    removeButton.addEventListener("click", () => {
      removedIndex = watchlist.findIndex((anime) => anime.id === item.id);

      if (removedIndex === -1) return;

      removedAnime = watchlist[removedIndex];

      watchlist.splice(removedIndex, 1);

      localStorage.setItem("hype-watchlist", JSON.stringify(watchlist));

      renderWatchlist();
      if (recommendationAnimeList.length > 0) {
        buildRecommendations(recommendationAnimeList);
      }

      watchlistToast.classList.add("active");

      clearTimeout(toastTimeout);

      toastTimeout = setTimeout(() => {
        watchlistToast.classList.remove("active");

        removedAnime = null;
        removedIndex = -1;
      }, 5000);
    });

    watchlistContainer.appendChild(card);
  });

  if (window.lucide) {
    lucide.createIcons();
  }
}

// ==========================================
// 14. WATCHLIST FILTER BUTTONS
// ==========================================

const watchlistFilters = document.querySelectorAll(".watchlist-filter");

watchlistFilters.forEach((button) => {
  button.addEventListener("click", () => {
    currentWatchlistFilter = button.dataset.filter;

    watchlistFilters.forEach((filter) => {
      filter.classList.remove("active");
    });

    button.classList.add("active");

    renderWatchlist();
  });
});

// ==========================================
// 15. CONTINUE WATCHING SECTION
// ==========================================

function renderContinueWatching() {
  const continueContainer = document.getElementById("continue-watching");

  const continueEmpty = document.getElementById("continue-empty");

  if (!continueContainer || !continueEmpty) return;

  const watchingAnime = watchlist.filter((item) => item.status === "Watching");

  continueContainer.innerHTML = "";

  if (watchingAnime.length === 0) {
    continueEmpty.style.display = "block";

    return;
  }

  continueEmpty.style.display = "none";

  watchingAnime.forEach((item) => {
    const totalEpisodes = parseInt(item.episodes, 10);

    const hasEpisodeCount = Number.isFinite(totalEpisodes) && totalEpisodes > 0;

    const progress = Number(item.progress) || 0;

    const percentage = hasEpisodeCount
      ? Math.min((progress / totalEpisodes) * 100, 100)
      : 0;

    const card = document.createElement("article");

    card.classList.add("content-card");

    card.innerHTML = `
      <div class="poster">
        <img
          src="${item.image || ""}"
          alt="${getDisplayTitle(item)}"
        >
      </div>

      <div class="card-info">
        <h3>${getDisplayTitle(item)}</h3>

        <div class="continue-progress-info">
          <span>Episode ${progress}</span>

          <span>
            ${hasEpisodeCount ? `of ${totalEpisodes}` : "of TBA"}
          </span>
        </div>

        <div class="progress-track">
          <div
            class="progress-fill"
            style="width: ${percentage}%"
          ></div>
        </div>
      </div>
    `;

    continueContainer.appendChild(card);
  });
}

// ==========================================
// 16. UNDO WATCHLIST REMOVAL
// ==========================================

undoButton.addEventListener("click", () => {
  if (!removedAnime) return;

  watchlist.splice(removedIndex, 0, removedAnime);

  localStorage.setItem("hype-watchlist", JSON.stringify(watchlist));

  renderWatchlist();
  if (recommendationAnimeList.length > 0) {
    buildRecommendations(recommendationAnimeList);
  }

  watchlistToast.classList.remove("active");

  clearTimeout(toastTimeout);

  removedAnime = null;

  removedIndex = -1;
});

// ==========================================
// INITIAL WATCHLIST RENDERING
// ==========================================

renderWatchlist();

// ==========================================
// 17. PAGE NAVIGATION
// ==========================================

const homeView = document.getElementById("home-view");

const watchlistView = document.getElementById("watchlist");

const homeLink = document.getElementById("home-link");

const watchlistLink = document.getElementById("watchlist-link");

function showView(view) {
  document.querySelectorAll(".page-view").forEach((page) => {
    page.classList.remove("active");
  });

  view.classList.add("active");

  window.scrollTo({
    top: 0,
    behavior: "smooth",
  });
}

homeLink.addEventListener("click", (event) => {
  event.preventDefault();

  showView(homeView);
});

watchlistLink.addEventListener("click", (event) => {
  event.preventDefault();

  showView(watchlistView);

  renderWatchlist();
});

showView(homeView);

// ==========================================
// 18. FOR YOU CAROUSEL NAVIGATION
// ==========================================

const forYouCarousel = document.getElementById("for-you");

const previousButton = document.getElementById("for-you-prev");

const nextButton = document.getElementById("for-you-next");

previousButton.addEventListener("click", () => {
  forYouCarousel.scrollBy({
    left: -forYouCarousel.clientWidth * 0.8,
    behavior: "smooth",
  });
});

nextButton.addEventListener("click", () => {
  forYouCarousel.scrollBy({
    left: forYouCarousel.clientWidth * 0.8,
    behavior: "smooth",
  });
});

function updateCarouselButtons() {
  previousButton.disabled = forYouCarousel.scrollLeft <= 0;

  nextButton.disabled =
    forYouCarousel.scrollLeft + forYouCarousel.clientWidth >=
    forYouCarousel.scrollWidth - 1;
}

forYouCarousel.addEventListener("scroll", updateCarouselButtons);

updateCarouselButtons();

window.addEventListener("resize", updateCarouselButtons);

// ==========================================
// APPLY SAVED TITLE LANGUAGE
// ==========================================

updateTitleLanguageUI();
