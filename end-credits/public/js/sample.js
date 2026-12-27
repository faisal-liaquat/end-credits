/*
 * A made up diary, so people can see the site before they bring their own file.
 * The films are real. The dates, ratings and reviews are invented, and the
 * public scores are rounded.
 */
(function (root) {
  "use strict";

  const EC = (root.EC = root.EC || {});

  // title | year | minutes | genres | directors | cast | countries | language | public score | votes
  const FILMS = `
In the Mood for Love|2000|99|Drama, Romance|Wong Kar-wai|Tony Leung Chiu-wai, Maggie Cheung|Hong Kong, France|cn|8.1|3000
Chungking Express|1994|102|Drama, Comedy, Romance|Wong Kar-wai|Brigitte Lin, Tony Leung Chiu-wai, Faye Wong|Hong Kong|cn|8.0|1900
Happy Together|1997|96|Drama, Romance|Wong Kar-wai|Leslie Cheung, Tony Leung Chiu-wai|Hong Kong|cn|7.7|900
Fallen Angels|1995|99|Drama, Crime|Wong Kar-wai|Leon Lai, Michelle Reis, Takeshi Kaneshiro|Hong Kong|cn|7.6|800
2046|2004|129|Drama, Romance|Wong Kar-wai|Tony Leung Chiu-wai, Zhang Ziyi, Faye Wong|Hong Kong, China, France|cn|7.2|700
Seven Samurai|1954|207|Action, Drama|Akira Kurosawa|Toshiro Mifune, Takashi Shimura|Japan|ja|8.5|3900
High and Low|1963|143|Drama, Crime, Thriller|Akira Kurosawa|Toshiro Mifune, Tatsuya Nakadai|Japan|ja|8.3|900
Ikiru|1952|143|Drama|Akira Kurosawa|Takashi Shimura|Japan|ja|8.3|1200
Ran|1985|160|Action, Drama, History|Akira Kurosawa|Tatsuya Nakadai, Mieko Harada|Japan, France|ja|8.0|1500
Tokyo Story|1953|137|Drama|Yasujiro Ozu|Chishu Ryu, Setsuko Hara|Japan|ja|8.1|1100
Spirited Away|2001|125|Animation, Family, Fantasy|Hayao Miyazaki|Rumi Hiiragi, Miyu Irino|Japan|ja|8.5|17000
Princess Mononoke|1997|134|Adventure, Fantasy, Animation|Hayao Miyazaki|Yoji Matsuda, Yuriko Ishida|Japan|ja|8.3|8500
Perfect Blue|1998|82|Animation, Thriller|Satoshi Kon|Junko Iwao|Japan|ja|8.3|3000
Drive My Car|2021|179|Drama|Ryusuke Hamaguchi|Hidetoshi Nishijima, Toko Miura|Japan|ja|7.5|1000
Perfect Days|2023|124|Drama|Wim Wenders|Koji Yakusho|Japan, Germany|ja|7.8|1400
Paris, Texas|1984|147|Drama|Wim Wenders|Harry Dean Stanton, Nastassja Kinski|Germany, France, United Kingdom|en|7.9|1700
Wings of Desire|1987|128|Drama, Fantasy, Romance|Wim Wenders|Bruno Ganz, Solveig Dommartin|Germany, France|de|7.8|900
M|1931|111|Drama, Thriller, Crime|Fritz Lang|Peter Lorre|Germany|de|8.1|2300
Metropolis|1927|153|Drama, Science Fiction|Fritz Lang|Brigitte Helm, Gustav Fröhlich|Germany|de|8.1|2700
The Lives of Others|2006|137|Drama, Thriller|Florian Henckel von Donnersmarck|Ulrich Mühe, Martina Gedeck, Sebastian Koch|Germany|de|8.0|3600
Parasite|2019|133|Comedy, Thriller, Drama|Bong Joon-ho|Song Kang-ho, Lee Sun-kyun, Cho Yeo-jeong|South Korea|ko|8.5|19000
Memories of Murder|2003|132|Crime, Drama, Thriller|Bong Joon-ho|Song Kang-ho, Kim Sang-kyung|South Korea|ko|8.1|4100
The Handmaiden|2016|145|Thriller, Drama, Romance|Park Chan-wook|Kim Min-hee, Kim Tae-ri, Ha Jung-woo|South Korea|ko|8.2|3900
Decision to Leave|2022|139|Thriller, Mystery, Romance|Park Chan-wook|Park Hae-il, Tang Wei|South Korea|ko|7.4|1300
Burning|2018|148|Mystery, Drama, Thriller|Lee Chang-dong|Yoo Ah-in, Steven Yeun, Jeon Jong-seo|South Korea, Japan|ko|7.4|1800
Portrait of a Lady on Fire|2019|122|Drama, Romance|Céline Sciamma|Noémie Merlant, Adèle Haenel|France|fr|8.1|2900
La Haine|1995|98|Drama|Mathieu Kassovitz|Vincent Cassel, Hubert Koundé, Saïd Taghmaoui|France|fr|8.1|4000
The 400 Blows|1959|99|Drama|François Truffaut|Jean-Pierre Léaud|France|fr|8.0|2100
Playtime|1967|124|Comedy|Jacques Tati|Jacques Tati|France|fr|7.6|700
Anatomy of a Fall|2023|152|Mystery, Drama, Thriller|Justine Triet|Sandra Hüller, Swann Arlaud, Milo Machado-Graner|France|fr|7.5|2600
The Zone of Interest|2023|105|Drama, History, War|Jonathan Glazer|Christian Friedel, Sandra Hüller|United Kingdom, Poland, United States of America|de|7.0|2300
Aftersun|2022|101|Drama|Charlotte Wells|Paul Mescal, Frankie Corio|United Kingdom, United States of America|en|7.7|1700
Past Lives|2023|106|Drama, Romance|Celine Song|Greta Lee, Teo Yoo, John Magaro|United States of America, South Korea|en|7.7|1900
The Worst Person in the World|2021|128|Drama, Romance, Comedy|Joachim Trier|Renate Reinsve, Anders Danielsen Lie|Norway, France, Sweden|no|7.5|1500
Sentimental Value|2025|133|Drama|Joachim Trier|Renate Reinsve, Stellan Skarsgård, Elle Fanning|Norway, Germany, France|no|7.8|500
Oslo, August 31st|2011|95|Drama|Joachim Trier|Anders Danielsen Lie|Norway|no|7.5|400
Another Round|2020|117|Comedy, Drama|Thomas Vinterberg|Mads Mikkelsen, Thomas Bo Larsen|Denmark, Sweden|da|7.6|3100
The Seventh Seal|1957|96|Fantasy, Drama|Ingmar Bergman|Max von Sydow, Gunnar Björnstrand|Sweden|sv|8.0|2800
Persona|1966|83|Drama|Ingmar Bergman|Bibi Andersson, Liv Ullmann|Sweden|sv|8.1|2100
Stalker|1979|162|Science Fiction, Drama|Andrei Tarkovsky|Alexander Kaidanovsky, Anatoly Solonitsyn|Soviet Union|ru|8.1|2300
A Separation|2011|123|Drama|Asghar Farhadi|Payman Maadi, Leila Hatami|Iran|fa|7.9|1700
Close-Up|1990|98|Drama, Crime|Abbas Kiarostami|Hossain Sabzian, Mohsen Makhmalbaf|Iran|fa|7.8|500
Taste of Cherry|1997|99|Drama|Abbas Kiarostami|Homayoun Ershadi|Iran, France|fa|7.6|600
City of God|2002|129|Drama, Crime|Fernando Meirelles|Alexandre Rodrigues, Leandro Firmino|Brazil|pt|8.4|7700
Bicycle Thieves|1948|89|Drama|Vittorio De Sica|Lamberto Maggiorani, Enzo Staiola|Italy|it|8.2|2500
8½|1963|139|Drama, Fantasy|Federico Fellini|Marcello Mastroianni, Claudia Cardinale|Italy, France|it|8.1|2300
Cinema Paradiso|1988|124|Drama, Romance|Giuseppe Tornatore|Philippe Noiret, Salvatore Cascio|Italy, France|it|8.4|4500
Pather Panchali|1955|125|Drama|Satyajit Ray|Kanu Banerjee, Karuna Banerjee|India|bn|8.0|400
3 Idiots|2009|170|Drama, Comedy|Rajkumar Hirani|Aamir Khan, Kareena Kapoor, R. Madhavan|India|hi|8.0|2500
Vertigo|1958|128|Mystery, Romance, Thriller|Alfred Hitchcock|James Stewart, Kim Novak|United States of America|en|8.1|5900
Rear Window|1954|112|Thriller, Mystery|Alfred Hitchcock|James Stewart, Grace Kelly|United States of America|en|8.3|6700
North by Northwest|1959|136|Adventure, Thriller, Mystery|Alfred Hitchcock|Cary Grant, Eva Marie Saint|United States of America|en|8.0|4300
12 Angry Men|1957|97|Drama|Sidney Lumet|Henry Fonda, Lee J. Cobb|United States of America|en|8.5|9300
The Apartment|1960|125|Comedy, Drama, Romance|Billy Wilder|Jack Lemmon, Shirley MacLaine|United States of America|en|8.2|2300
Singin' in the Rain|1952|103|Comedy, Music, Romance|Stanley Donen, Gene Kelly|Gene Kelly, Debbie Reynolds, Donald O'Connor|United States of America|en|8.1|3300
2001: A Space Odyssey|1968|149|Science Fiction, Mystery, Adventure|Stanley Kubrick|Keir Dullea, Gary Lockwood|United Kingdom, United States of America|en|8.1|12000
Barry Lyndon|1975|185|Drama, Romance, War, History|Stanley Kubrick|Ryan O'Neal, Marisa Berenson|United Kingdom, United States of America|en|8.0|3000
Alien|1979|117|Horror, Science Fiction|Ridley Scott|Sigourney Weaver, Tom Skerritt|United Kingdom, United States of America|en|8.2|15000
Blade Runner|1982|118|Science Fiction, Drama, Thriller|Ridley Scott|Harrison Ford, Rutger Hauer|United States of America|en|7.9|14000
The Thing|1982|109|Horror, Mystery, Science Fiction|John Carpenter|Kurt Russell, Keith David|United States of America|en|8.1|7500
Do the Right Thing|1989|120|Drama|Spike Lee|Spike Lee, Danny Aiello, Ossie Davis|United States of America|en|7.7|1800
Heat|1995|170|Crime, Drama, Action|Michael Mann|Al Pacino, Robert De Niro, Val Kilmer|United States of America|en|7.9|7600
Before Sunrise|1995|101|Drama, Romance|Richard Linklater|Ethan Hawke, Julie Delpy|United States of America, Austria|en|8.0|4400
Before Sunset|2004|80|Drama, Romance|Richard Linklater|Ethan Hawke, Julie Delpy|United States of America, France|en|7.8|3200
Mulholland Drive|2001|147|Thriller, Drama, Mystery|David Lynch|Naomi Watts, Laura Harring|United States of America, France|en|7.8|6300
Blue Velvet|1986|120|Crime, Mystery, Thriller|David Lynch|Kyle MacLachlan, Isabella Rossellini, Laura Dern|United States of America|en|7.6|3200
Magnolia|1999|189|Drama|Paul Thomas Anderson|Tom Cruise, Julianne Moore, Philip Seymour Hoffman|United States of America|en|7.7|3700
Phantom Thread|2017|130|Drama, Romance|Paul Thomas Anderson|Daniel Day-Lewis, Vicky Krieps, Lesley Manville|United States of America, United Kingdom|en|7.3|2800
One Battle After Another|2025|162|Thriller, Crime, Action|Paul Thomas Anderson|Leonardo DiCaprio, Teyana Taylor, Benicio del Toro|United States of America|en|7.5|2900
Zodiac|2007|157|Crime, Drama, Mystery|David Fincher|Jake Gyllenhaal, Mark Ruffalo, Robert Downey Jr.|United States of America|en|7.5|11000
The Social Network|2010|121|Drama|David Fincher|Jesse Eisenberg, Andrew Garfield|United States of America|en|7.4|13000
Whiplash|2014|107|Drama, Music|Damien Chazelle|Miles Teller, J.K. Simmons|United States of America|en|8.4|16000
La La Land|2016|129|Comedy, Drama, Romance, Music|Damien Chazelle|Ryan Gosling, Emma Stone|United States of America|en|7.9|17000
Moonlight|2016|111|Drama|Barry Jenkins|Trevante Rhodes, Mahershala Ali, Naomie Harris|United States of America|en|7.4|7000
Interstellar|2014|169|Adventure, Drama, Science Fiction|Christopher Nolan|Matthew McConaughey, Anne Hathaway|United States of America, United Kingdom|en|8.5|38000
The Lighthouse|2019|109|Drama, Fantasy, Thriller|Robert Eggers|Robert Pattinson, Willem Dafoe|United States of America, Canada|en|7.5|5000
The Grand Budapest Hotel|2014|100|Comedy, Drama|Wes Anderson|Ralph Fiennes, Tony Revolori, Willem Dafoe|United States of America, Germany|en|8.0|15000
Fantastic Mr. Fox|2009|87|Adventure, Animation, Comedy, Family|Wes Anderson|George Clooney, Meryl Streep, Willem Dafoe|United States of America, United Kingdom|en|7.7|5600
Everything Everywhere All at Once|2022|140|Action, Adventure, Science Fiction|Daniel Kwan, Daniel Scheinert|Michelle Yeoh, Ke Huy Quan, Stephanie Hsu|United States of America|en|7.7|7000
Poor Things|2023|141|Science Fiction, Romance, Comedy|Yorgos Lanthimos|Emma Stone, Mark Ruffalo, Willem Dafoe|Ireland, United Kingdom, United States of America|en|7.6|4900
The Favourite|2018|120|Drama, Comedy, History|Yorgos Lanthimos|Olivia Colman, Emma Stone, Rachel Weisz|Ireland, United Kingdom, United States of America|en|7.5|6200
Bugonia|2025|118|Science Fiction, Comedy, Crime|Yorgos Lanthimos|Emma Stone, Jesse Plemons|Ireland, South Korea, United States of America|en|7.4|1800
Sinners|2025|138|Horror, Action, Thriller|Ryan Coogler|Michael B. Jordan, Hailee Steinfeld, Delroy Lindo|United States of America|en|7.5|4100
The Holdovers|2023|133|Comedy, Drama|Alexander Payne|Paul Giamatti, Da'Vine Joy Randolph|United States of America|en|7.7|1900
Dune: Part Two|2024|167|Science Fiction, Adventure|Denis Villeneuve|Timothée Chalamet, Zendaya, Rebecca Ferguson|United States of America|en|8.1|7500
Arrival|2016|116|Drama, Science Fiction, Mystery|Denis Villeneuve|Amy Adams, Jeremy Renner|United States of America, Canada|en|7.6|18000
Killers of the Flower Moon|2023|206|Crime, Drama, History|Martin Scorsese|Leonardo DiCaprio, Lily Gladstone, Jesse Plemons|United States of America|en|7.4|4000
Goodfellas|1990|145|Drama, Crime|Martin Scorsese|Robert De Niro, Ray Liotta, Joe Pesci|United States of America|en|8.5|13500
Cats|2019|110|Fantasy, Comedy, Drama|Tom Hooper|Francesca Hayward, Judi Dench, Idris Elba|United Kingdom, United States of America|en|4.2|1200
The Room|2003|99|Drama, Romance|Tommy Wiseau|Tommy Wiseau, Greg Sestero|United States of America|en|4.0|900
`;

  const FIXED_RATINGS = {
    "In the Mood for Love": 5, "Paris, Texas": 5, "Seven Samurai": 5, "Aftersun": 5, "Chungking Express": 5, "High and Low": 5,
    "Portrait of a Lady on Fire": 5, "Parasite": 4.5, "Perfect Days": 4.5, "Stalker": 3, "Cats": 1, "The Room": 4,
    "Metropolis": 3, "Everything Everywhere All at Once": 2.5, "Interstellar": 3, "La La Land": 4.5, "Magnolia": 2.5, "Poor Things": 3,
  };

  const REVIEWS = {
    "In the Mood for Love": "Every hallway in this film feels like it is holding its breath. I noticed the clocks this time, and how often the camera waits in a doorway after people have left. The colours are rich, the music comes back like a memory, and nothing is said out loud. I still think about the noodles, the rain and the stairs.",
    "Aftersun": "Quiet for most of its running time and then it lands all at once. The dance floor scene is one of the best endings I have seen in years.",
    "Perfect Days": "A film about noticing things. I walked home slowly after this one and looked at the trees.",
    "Seven Samurai": "More than three hours long and it moves faster than most new action films. The rain battle is still the standard.",
    "Paris, Texas": "The conversation through the glass is two people finally being honest. Beautiful colours from start to finish.",
    "The Room": "Watched with a full cinema and everyone knew the lines. A great night out.",
    "Sinners": "The music sequence in the middle is worth the ticket on its own. See it on the biggest screen you can.",
    "Zodiac": "Three hours of people reading files and I could not look away.",
    "High and Low": "The first hour happens in one living room and it is as tense as any thriller made since.",
  };

  const REWATCHES = ["In the Mood for Love", "In the Mood for Love", "La La Land", "Spirited Away", "Before Sunrise", "Fantastic Mr. Fox", "Alien", "Parasite", "The Grand Budapest Hotel", "Before Sunset", "Heat"];

  // Films seen in each month of the sample year, January to December.
  const MONTH_COUNTS = [9, 7, 11, 6, 5, 6, 8, 7, 9, 15, 10, 8];

  /** Small seeded random generator, so the sample is the same every time. */
  function seeded(seed) {
    let state = seed;
    return () => {
      state = (state + 0x6d2b79f5) | 0;
      let t = Math.imul(state ^ (state >>> 15), 1 | state);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function shuffle(list, random) {
    const copy = [...list];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }

  function sampleLibrary() {
    const year = 2026;
    const random = seeded(24);
    const list = (text) => text.split(",").map((part) => part.trim()).filter(Boolean);
    const people = (text) => list(text).map((name) => ({ name, photo: null }));
    const details = new Map();
    const films = FILMS.trim().split("\n").map((line) => {
      const [title, released, runtime, genres, directors, cast, countries, language, score, votes] = line.split("|");
      const film = { key: EC.filmKey(title, Number(released)), title, year: Number(released), score: Number(score) };
      details.set(film.key, {
        id: null,
        poster: null,
        runtime: Number(runtime),
        genres: list(genres),
        directors: people(directors),
        cast: people(cast),
        countries: list(countries),
        language,
        score: Number(score),
        votes: Number(votes),
      });
      return film;
    });
    const byTitle = new Map(films.map((film) => [film.title, film]));

    // Weekends get more films than weekdays. October has a run of days in a row.
    const dates = [];
    MONTH_COUNTS.forEach((count, month) => {
      const daysInMonth = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
      const limit = month === 11 ? 26 : daysInMonth;
      const pool = [];
      for (let day = 1; day <= limit; day++) {
        const weekday = new Date(Date.UTC(year, month, day)).getUTCDay();
        const weight = weekday === 0 || weekday === 6 ? 4 : weekday === 5 ? 3 : 1;
        for (let i = 0; i < weight; i++) pool.push(day);
      }
      const chosen = month === 9 ? [10, 11, 12, 13, 14, 15, 16, 17, 17, 17] : [];
      const order = shuffle(pool, random);
      while (chosen.length < count) chosen.push(order.pop());
      chosen.sort((a, b) => a - b).forEach((day) => {
        dates.push(`${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`);
      });
    });

    const order = shuffle(films, random);
    const first = byTitle.get("Paris, Texas");
    order.splice(order.indexOf(first), 1);
    order.unshift(first);
    const rewatches = REWATCHES.map((title) => byTitle.get(title));
    const seen = new Set();
    const entries = dates.map((date, index) => {
      const late = index > 55 && index % 5 === 0 && rewatches.length;
      const film = late || !order.length ? rewatches.shift() || films[index % films.length] : order.shift();
      const rewatch = seen.has(film.key);
      seen.add(film.key);
      const guess = film.score / 2 - 0.2 + (random() - 0.5) * 1.6;
      const rating = FIXED_RATINGS[film.title] || Math.min(4.5, Math.max(1.5, Math.round(guess * 2) / 2));
      return {
        key: film.key,
        title: film.title,
        year: film.year,
        date,
        rating,
        rewatch,
        liked: rating >= 4.5,
        tags: random() > 0.6 ? ["cinema"] : random() > 0.5 ? ["at home"] : [],
        review: rewatch ? "" : REVIEWS[film.title] || "",
        link: "",
        tmdb: null,
      };
    });

    const watchlist = Array.from({ length: 46 }, (_, index) => `${year}-${String((index % 12) + 1).padStart(2, "0")}-10`);
    return { source: "sample", name: "", entries, marked: [], watchlist, details };
  }

  EC.sampleLibrary = sampleLibrary;
})(globalThis);
