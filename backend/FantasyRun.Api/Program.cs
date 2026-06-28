using System.Text.Json;
using Npgsql;

var builder = WebApplication.CreateBuilder(args);
builder.Services.AddCors(options => options.AddDefaultPolicy(policy => policy.AllowAnyOrigin().AllowAnyHeader().AllowAnyMethod()));
builder.Services.AddSingleton<Db>();
builder.Services.AddSingleton<GameEngine>();

var app = builder.Build();
app.UseCors();

await app.Services.GetRequiredService<Db>().InitializeAsync();

app.MapGet("/health", () => Results.Ok(new { status = "healthy", app = "Fantasy Run", time = DateTimeOffset.UtcNow }));
app.MapGet("/api/state", async (Db db) => Results.Ok(await db.GetStateAsync()));
app.MapGet("/api/world", async (Db db) => Results.Ok(await db.GetWorldAsync()));
app.MapGet("/api/activities", async (Db db) => Results.Ok(await db.GetActivitiesAsync()));
app.MapGet("/api/events", async (Db db) => Results.Ok(await db.GetEventsAsync()));
app.MapGet("/api/achievements", async (Db db) => Results.Ok(await db.GetAchievementsAsync()));
app.MapGet("/api/weather", () => Results.Ok(FantasyWeather.Current()));
app.MapPost("/api/activities", async (ActivityInput input, Db db, GameEngine engine) =>
{
    var result = await engine.RecordActivityAsync(input);
    return Results.Created($"/api/activities/{result.Activity.Id}", result);
});
app.MapPost("/api/hero", async (HeroUpdate input, Db db) => Results.Ok(await db.UpdateHeroAsync(input)));
app.MapPost("/api/progress/reset-demo", async (Db db) => { await db.ResetDemoAsync(); return Results.Ok(await db.GetStateAsync()); });

app.Run();

public record Hero(int Id, string Name, string Avatar, string Class, int Level, int Xp, int Endurance, string Title, double WorldMeters, int StreakDays);
public record Region(int Id, string Name, string Biome, double StartKm, double EndKm, string Description, string Icon, string Mood, string MusicTheme, bool Discovered);
public record Place(int Id, string Name, string Type, double Km, string Region, string Description, bool Discovered);
public record Quest(int Id, string Title, string Description, double TargetKm, string Type, bool Completed, int XpReward);
public record Activity(int Id, string Mode, double DistanceMeters, int DurationSeconds, int ElevationMeters, int Steps, DateTimeOffset StartedAt, double FromMeter, double ToMeter, int XpEarned, string Notes);
public record GameEvent(int Id, string Kind, string Title, string Description, double AtMeter, DateTimeOffset CreatedAt, bool Resolved);
public record Achievement(int Id, string Code, string Title, string Description, bool Unlocked, DateTimeOffset? UnlockedAt);
public record WorldState(Hero Hero, IReadOnlyList<Region> Regions, IReadOnlyList<Place> Places, IReadOnlyList<Quest> Quests, IReadOnlyList<Activity> Activities, IReadOnlyList<GameEvent> Events, IReadOnlyList<Achievement> Achievements, FantasyWeather Weather, ProgressSummary Progress);
public record ProgressSummary(double TotalKm, double ExploredPercent, int PlacesDiscovered, int QuestsCompleted, int AchievementsUnlocked, string CurrentRegion, string NextDestination, double MetersToNextQuest);
public record ActivityInput(string Mode, double? DistanceMeters, int? DurationSeconds, int? ElevationMeters, int? Steps, double? StepLengthMeters, string? Notes);
public record ActivityResult(Activity Activity, Hero Hero, IReadOnlyList<Quest> CompletedQuests, IReadOnlyList<GameEvent> NewEvents, IReadOnlyList<Achievement> NewAchievements, ProgressSummary Progress);
public record HeroUpdate(string Name, string Avatar, string Class);
public record FantasyWeather(string Condition, int Temperature, string Wind, string TimeOfDay, string Recommendation)
{
    public static FantasyWeather Current()
    {
        var hour = DateTimeOffset.Now.Hour;
        var day = DateTimeOffset.Now.DayOfYear;
        var conditions = new[] { "Sonne über den Goldfeldern", "Nebel im Alten Wald", "Regen an der Steinbrücke", "Wind über den Nordklippen", "Schnee im Frostkamm", "Gewitter am Vulkan" };
        var condition = conditions[day % conditions.Length];
        var time = hour switch { < 6 => "Nacht", < 10 => "Sonnenaufgang", < 18 => "Tag", < 21 => "Abend", _ => "Nacht" };
        var temp = 8 + (day % 18);
        var rec = temp >= 24 ? "Leichter Lauf durch Wälder oder Indoor-Stepper: Die Weltkarte zählt beides fair." : condition.Contains("Gewitter") ? "Heute lieber Indoor-Training: Die Karawane wartet auch auf dem Stepper." : "Guter Tag für eine längere Etappe bis zum nächsten Ort.";
        return new(condition, temp, $"{8 + day % 22} km/h", time, rec);
    }
}

public class GameEngine(Db db)
{
    private static readonly string[] EventTitles = ["Ein Händler kreuzt deinen Weg", "Eine eingestürzte Brücke", "Drachenschatten am Himmel", "Verborgene Mine entdeckt", "Eine Karawane bittet um Hilfe", "Ein geheimnisvoller Turm erscheint", "Schatz im Moos", "Wanderer am Wegstein"];

    public async Task<ActivityResult> RecordActivityAsync(ActivityInput input)
    {
        var hero = await db.GetHeroAsync();
        var distance = input.DistanceMeters ?? Math.Max(0, (input.Steps ?? 0) * (input.StepLengthMeters ?? 0.72));
        if (distance <= 0) throw new BadHttpRequestException("Distance or steps with step length are required.");
        var duration = Math.Max(60, input.DurationSeconds ?? (int)Math.Round(distance / 1.35));
        var elevation = Math.Max(0, input.ElevationMeters ?? 0);
        var xp = (int)Math.Round(distance / 10.0 + elevation * 2 + (input.Mode.Equals("indoor", StringComparison.OrdinalIgnoreCase) ? 25 : 0));
        var from = hero.WorldMeters;
        var to = from + distance;
        var newLevel = Math.Max(hero.Level, 1 + (hero.Xp + xp) / 1000);
        var title = newLevel switch { >= 20 => "Legende der Weltstraße", >= 10 => "Kartograph der Reiche", >= 5 => "Nebelbrecher", _ => "Pfadfinder" };
        var updatedHero = hero with { Xp = hero.Xp + xp, Level = newLevel, Title = title, WorldMeters = to, Endurance = hero.Endurance + (distance >= 5000 ? 1 : 0), StreakDays = hero.StreakDays + 1 };
        await db.SaveHeroAsync(updatedHero);
        var activity = await db.InsertActivityAsync(new(input.Mode.ToLowerInvariant(), distance, duration, elevation, input.Steps ?? 0, from, to, xp, input.Notes ?? ""));
        var completed = await db.CompleteReachedQuestsAsync(to);
        var newEvents = new List<GameEvent>();
        if (((int)(to / 900)) > ((int)(from / 900)) || distance > 2500)
        {
            var idx = Math.Abs(HashCode.Combine((int)to, DateTimeOffset.UtcNow.DayOfYear)) % EventTitles.Length;
            newEvents.Add(await db.InsertEventAsync("encounter", EventTitles[idx], EventDescription(EventTitles[idx]), to));
        }
        var achievements = await db.UnlockAchievementsAsync(updatedHero, await db.GetActivitiesAsync());
        var progress = await db.GetProgressAsync();
        return new(activity, updatedHero, completed, newEvents, achievements, progress);
    }

    private static string EventDescription(string title) => title switch
    {
        "Ein Händler kreuzt deinen Weg" => "Er bietet Kartenfragmente, Kräuter und Geschichten über den nächsten Pass an.",
        "Eine eingestürzte Brücke" => "Du findest einen Umweg am Flussufer. Die nächste Quest führt über alte Steine.",
        "Drachenschatten am Himmel" => "Kein Kampf – nur ein epischer Moment, der deinen Helden weiter antreibt.",
        "Verborgene Mine entdeckt" => "In den Felsen glitzern Kristalle. Sammle sie durch weitere Kilometer.",
        _ => "Ein unerwartetes Ereignis macht diese Etappe zu einem neuen Kapitel."
    };
}

public record NewActivity(string Mode, double DistanceMeters, int DurationSeconds, int ElevationMeters, int Steps, double FromMeter, double ToMeter, int XpEarned, string Notes);

public class Db(IConfiguration configuration)
{
    private readonly string _connectionString = configuration.GetConnectionString("Default") ?? Environment.GetEnvironmentVariable("ConnectionStrings__Default") ?? "Host=localhost;Port=5432;Database=fantasyrun;Username=fantasyrun;Password=fantasyrun";

    private async Task<NpgsqlConnection> OpenAsync()
    {
        var conn = new NpgsqlConnection(_connectionString);
        await conn.OpenAsync();
        return conn;
    }

    public async Task InitializeAsync()
    {
        await using var c = await OpenAsync();
        await using var cmd = new NpgsqlCommand(SchemaSql, c);
        await cmd.ExecuteNonQueryAsync();
        await SeedAsync(c);
    }

    private static readonly string SchemaSql = """
CREATE TABLE IF NOT EXISTS hero(id int primary key, name text not null, avatar text not null, class text not null, level int not null, xp int not null, endurance int not null, title text not null, world_meters double precision not null, streak_days int not null);
CREATE TABLE IF NOT EXISTS regions(id serial primary key, name text not null, biome text not null, start_km double precision not null, end_km double precision not null, description text not null, icon text not null, mood text not null, music_theme text not null);
CREATE TABLE IF NOT EXISTS places(id serial primary key, name text not null, type text not null, km double precision not null, region text not null, description text not null);
CREATE TABLE IF NOT EXISTS quests(id serial primary key, title text not null, description text not null, target_km double precision not null, type text not null, completed bool not null default false, xp_reward int not null);
CREATE TABLE IF NOT EXISTS activities(id serial primary key, mode text not null, distance_meters double precision not null, duration_seconds int not null, elevation_meters int not null, steps int not null, started_at timestamptz not null, from_meter double precision not null, to_meter double precision not null, xp_earned int not null, notes text not null);
CREATE TABLE IF NOT EXISTS events(id serial primary key, kind text not null, title text not null, description text not null, at_meter double precision not null, created_at timestamptz not null, resolved bool not null default false);
CREATE TABLE IF NOT EXISTS achievements(id serial primary key, code text unique not null, title text not null, description text not null, unlocked bool not null default false, unlocked_at timestamptz null);
""";

    private async Task SeedAsync(NpgsqlConnection c)
    {
        await Exec(c, "INSERT INTO hero(id,name,avatar,class,level,xp,endurance,title,world_meters,streak_days) VALUES(1,'Arin','🧭','Waldläufer',1,0,10,'Pfadfinder',0,0) ON CONFLICT (id) DO NOTHING");
        if (await Count(c, "regions") == 0)
        {
            var regions = new[] {
                ("Grünwacht", "Wald", 0, 25, "Ein alter Wald mit Mooswegen, Kräutern und verborgenen Schreinen.", "🌲", "ruhig", "forest"),
                ("Silberkamm", "Gebirge", 25, 70, "Schneidende Pässe, Minen, Steinbrücken und Adlerhorste.", "⛰️", "episch", "mountain"),
                ("Sonnenmark", "Wüste", 70, 120, "Goldene Dünen, Oasen und Karawanenstraßen.", "🏜️", "weit", "desert"),
                ("Nebelbruch", "Sumpf", 120, 170, "Flüsternde Wasser, alte Holzstege und versunkene Tempel.", "🌫️", "mystisch", "swamp"),
                ("Frostkamm", "Eis", 170, 240, "Gletscher, Eishöhlen und leuchtende Nordlichter.", "❄️", "einsam", "ice"),
                ("Aschenkrone", "Vulkan", 240, 310, "Lavaschluchten, Ruinen und schwarze Türme.", "🌋", "gefährlich", "volcano"),
                ("Saphirküste", "Küste", 310, 420, "Inseln, Häfen, Brücken und versunkene Städte.", "🌊", "abenteuerlich", "coast")
            };
            foreach (var r in regions) await Exec(c, "INSERT INTO regions(name,biome,start_km,end_km,description,icon,mood,music_theme) VALUES($1,$2,$3,$4,$5,$6,$7,$8)", r.Item1,r.Item2,r.Item3,r.Item4,r.Item5,r.Item6,r.Item7,r.Item8);
        }
        if (await Count(c, "places") == 0)
        {
            var places = new[] {
                ("Dorf Moosheim","Dorf",5,"Grünwacht","Erstes Dorf am Waldweg mit Brunnen und Händler."), ("Ruine der Eulen","Ruine",12,"Grünwacht","Ein überwucherter Turm voller alter Schriftrollen."), ("Nebelwald-Schrein","Tempel",22,"Grünwacht","Hier beginnt der tiefe Wald."),
                ("Steinpass","Pass",31,"Silberkamm","Ein windiger Gebirgspass."), ("Mine Tiefenglanz","Mine",46,"Silberkamm","Kristalle und Goldadern warten."), ("Burg Graufels","Burg",62,"Silberkamm","Eine alte Festung über dem Tal."),
                ("Oase Liora","Oase",88,"Sonnenmark","Karawanen ruhen unter Palmen."), ("Tempel der Sonne","Tempel",111,"Sonnenmark","Goldene Säulen im Sand."),
                ("Sumpfdorf Nyr","Dorf",134,"Nebelbruch","Laternen spiegeln sich im dunklen Wasser."), ("Versunkene Treppe","Ruine",158,"Nebelbruch","Steine führen unter die Wasserlinie."),
                ("Eishöhle Veyr","Höhle",196,"Frostkamm","Blaues Licht in tiefem Eis."), ("Feuerturm","Turm",268,"Aschenkrone","Ein schwarzer Turm am Lavafeld."), ("Hafen Auralis","Stadt",333,"Saphirküste","Schiffe, Möwen und Geschichten über Inseln.")
            };
            foreach (var p in places) await Exec(c, "INSERT INTO places(name,type,km,region,description) VALUES($1,$2,$3,$4,$5)", p.Item1,p.Item2,p.Item3,p.Item4,p.Item5);
        }
        if (await Count(c, "quests") == 0)
        {
            var quests = new[] {
                ("Laufe 5 km bis Moosheim","Erreiche das erste Dorf und schalte Händlergeschichten frei.",5,"travel",150), ("Erkunde den Nebelwald","Reise 22 km bis zum Schrein im Wald.",22,"explore",300), ("Erreiche den Gebirgspass","Durchquere den ersten Anstieg in den Silberkamm.",31,"travel",350), ("Entdecke fünf Ruinen und Orte","Besuche mehrere Orte durch echte Kilometer.",62,"discover",500), ("Durchquere die Sonnenmark","Schaffe die lange Wüstenstraße bis zur Oase.",88,"travel",650), ("Reise in den Norden","Erreiche den Frostkamm und überstehe die Kälte.",170,"travel",900), ("Besteige die Aschenkrone","Arbeite dich bis zum Vulkan vor.",240,"epic",1200)
            };
            foreach (var q in quests) await Exec(c, "INSERT INTO quests(title,description,target_km,type,xp_reward) VALUES($1,$2,$3,$4,$5)", q.Item1,q.Item2,q.Item3,q.Item4,q.Item5);
        }
        if (await Count(c, "achievements") == 0)
        {
            var a = new[] { ("first_km","Erster Kilometer","Die Reise beginnt."), ("five_km","Erste 5 km","Das erste Dorf ist nah."), ("hundred_km","Erste 100 km","Du bist ein echter Weltenwanderer."), ("first_indoor","Stepper-Held","Indoor zählt genauso episch."), ("level_5","Nebelbrecher","Erreiche Level 5."), ("streak_7","Sieben-Tage-Serie","Eine Woche aktiv.") };
            foreach (var x in a) await Exec(c, "INSERT INTO achievements(code,title,description) VALUES($1,$2,$3) ON CONFLICT(code) DO NOTHING", x.Item1,x.Item2,x.Item3);
        }
    }

    private static async Task Exec(NpgsqlConnection c, string sql, params object[] args)
    {
        for (var i = 0; i < args.Length; i++) sql = sql.Replace($"${i + 1}", $"@p{i}");
        await using var cmd = new NpgsqlCommand(sql, c);
        for (var i = 0; i < args.Length; i++) cmd.Parameters.AddWithValue($"p{i}", args[i]);
        await cmd.ExecuteNonQueryAsync();
    }
    private static async Task<int> Count(NpgsqlConnection c, string table) { await using var cmd = new NpgsqlCommand($"SELECT count(*) FROM {table}", c); return Convert.ToInt32(await cmd.ExecuteScalarAsync()); }

    public async Task<Hero> GetHeroAsync() { await using var c = await OpenAsync(); await using var cmd = new NpgsqlCommand("SELECT id,name,avatar,class,level,xp,endurance,title,world_meters,streak_days FROM hero WHERE id=1", c); await using var r = await cmd.ExecuteReaderAsync(); await r.ReadAsync(); return new(r.GetInt32(0),r.GetString(1),r.GetString(2),r.GetString(3),r.GetInt32(4),r.GetInt32(5),r.GetInt32(6),r.GetString(7),r.GetDouble(8),r.GetInt32(9)); }
    public async Task SaveHeroAsync(Hero h) { await using var c = await OpenAsync(); await Exec(c, "UPDATE hero SET name=$1, avatar=$2, class=$3, level=$4, xp=$5, endurance=$6, title=$7, world_meters=$8, streak_days=$9 WHERE id=1", h.Name,h.Avatar,h.Class,h.Level,h.Xp,h.Endurance,h.Title,h.WorldMeters,h.StreakDays); }
    public async Task<Hero> UpdateHeroAsync(HeroUpdate u) { var h = await GetHeroAsync(); var updated = h with { Name = string.IsNullOrWhiteSpace(u.Name)?h.Name:u.Name, Avatar = string.IsNullOrWhiteSpace(u.Avatar)?h.Avatar:u.Avatar, Class = string.IsNullOrWhiteSpace(u.Class)?h.Class:u.Class }; await SaveHeroAsync(updated); return updated; }

    public async Task<Activity> InsertActivityAsync(NewActivity a)
    {
        await using var c = await OpenAsync();
        await using var cmd = new NpgsqlCommand("INSERT INTO activities(mode,distance_meters,duration_seconds,elevation_meters,steps,started_at,from_meter,to_meter,xp_earned,notes) VALUES(@mode,@distance,@duration,@elevation,@steps,now(),@from,@to,@xp,@notes) RETURNING id,started_at", c);
        cmd.Parameters.AddWithValue("mode", a.Mode);
        cmd.Parameters.AddWithValue("distance", a.DistanceMeters);
        cmd.Parameters.AddWithValue("duration", a.DurationSeconds);
        cmd.Parameters.AddWithValue("elevation", a.ElevationMeters);
        cmd.Parameters.AddWithValue("steps", a.Steps);
        cmd.Parameters.AddWithValue("from", a.FromMeter);
        cmd.Parameters.AddWithValue("to", a.ToMeter);
        cmd.Parameters.AddWithValue("xp", a.XpEarned);
        cmd.Parameters.AddWithValue("notes", a.Notes);
        await using var r = await cmd.ExecuteReaderAsync();
        await r.ReadAsync();
        return new(r.GetInt32(0), a.Mode, a.DistanceMeters, a.DurationSeconds, a.ElevationMeters, a.Steps, r.GetDateTime(1), a.FromMeter, a.ToMeter, a.XpEarned, a.Notes);
    }

    public async Task<GameEvent> InsertEventAsync(string kind,string title,string desc,double meter)
    {
        await using var c = await OpenAsync();
        await using var cmd = new NpgsqlCommand("INSERT INTO events(kind,title,description,at_meter,created_at) VALUES(@kind,@title,@description,@meter,now()) RETURNING id,created_at,resolved", c);
        cmd.Parameters.AddWithValue("kind", kind);
        cmd.Parameters.AddWithValue("title", title);
        cmd.Parameters.AddWithValue("description", desc);
        cmd.Parameters.AddWithValue("meter", meter);
        await using var r = await cmd.ExecuteReaderAsync();
        await r.ReadAsync();
        return new(r.GetInt32(0), kind, title, desc, meter, r.GetDateTime(1), r.GetBoolean(2));
    }

    public async Task<IReadOnlyList<Quest>> CompleteReachedQuestsAsync(double meters) { await using var c=await OpenAsync(); await using var cmd=new NpgsqlCommand("UPDATE quests SET completed=true WHERE completed=false AND target_km <= @km RETURNING id,title,description,target_km,type,completed,xp_reward", c); cmd.Parameters.AddWithValue("km", meters/1000.0); var list=new List<Quest>(); await using var r=await cmd.ExecuteReaderAsync(); while(await r.ReadAsync()) list.Add(new(r.GetInt32(0),r.GetString(1),r.GetString(2),r.GetDouble(3),r.GetString(4),r.GetBoolean(5),r.GetInt32(6))); return list; }
    public async Task<IReadOnlyList<Achievement>> UnlockAchievementsAsync(Hero h, IReadOnlyList<Activity> acts) { var total=h.WorldMeters/1000.0; var codes=new List<string>(); if(total>=1) codes.Add("first_km"); if(total>=5) codes.Add("five_km"); if(total>=100) codes.Add("hundred_km"); if(acts.Any(a=>a.Mode=="indoor")) codes.Add("first_indoor"); if(h.Level>=5) codes.Add("level_5"); if(h.StreakDays>=7) codes.Add("streak_7"); if(codes.Count==0) return []; await using var c=await OpenAsync(); var unlocked=new List<Achievement>(); foreach(var code in codes){ await using var cmd=new NpgsqlCommand("UPDATE achievements SET unlocked=true, unlocked_at=COALESCE(unlocked_at, now()) WHERE code=@code AND unlocked=false RETURNING id,code,title,description,unlocked,unlocked_at", c); cmd.Parameters.AddWithValue("code",code); await using var r=await cmd.ExecuteReaderAsync(); if(await r.ReadAsync()) unlocked.Add(new(r.GetInt32(0),r.GetString(1),r.GetString(2),r.GetString(3),r.GetBoolean(4),r.GetDateTime(5))); } return unlocked; }

    public async Task<IReadOnlyList<Region>> GetRegionsAsync(){ var hero=await GetHeroAsync(); await using var c=await OpenAsync(); await using var cmd=new NpgsqlCommand("SELECT id,name,biome,start_km,end_km,description,icon,mood,music_theme FROM regions ORDER BY start_km",c); var list=new List<Region>(); await using var r=await cmd.ExecuteReaderAsync(); while(await r.ReadAsync()) list.Add(new(r.GetInt32(0),r.GetString(1),r.GetString(2),r.GetDouble(3),r.GetDouble(4),r.GetString(5),r.GetString(6),r.GetString(7),r.GetString(8), hero.WorldMeters/1000.0 >= r.GetDouble(3))); return list; }
    public async Task<IReadOnlyList<Place>> GetPlacesAsync(){ var hero=await GetHeroAsync(); await using var c=await OpenAsync(); await using var cmd=new NpgsqlCommand("SELECT id,name,type,km,region,description FROM places ORDER BY km",c); var list=new List<Place>(); await using var r=await cmd.ExecuteReaderAsync(); while(await r.ReadAsync()) list.Add(new(r.GetInt32(0),r.GetString(1),r.GetString(2),r.GetDouble(3),r.GetString(4),r.GetString(5), hero.WorldMeters/1000.0 >= r.GetDouble(3))); return list; }
    public async Task<IReadOnlyList<Quest>> GetQuestsAsync(){ await using var c=await OpenAsync(); await using var cmd=new NpgsqlCommand("SELECT id,title,description,target_km,type,completed,xp_reward FROM quests ORDER BY target_km",c); var list=new List<Quest>(); await using var r=await cmd.ExecuteReaderAsync(); while(await r.ReadAsync()) list.Add(new(r.GetInt32(0),r.GetString(1),r.GetString(2),r.GetDouble(3),r.GetString(4),r.GetBoolean(5),r.GetInt32(6))); return list; }
    public async Task<IReadOnlyList<Activity>> GetActivitiesAsync(){ await using var c=await OpenAsync(); await using var cmd=new NpgsqlCommand("SELECT id,mode,distance_meters,duration_seconds,elevation_meters,steps,started_at,from_meter,to_meter,xp_earned,notes FROM activities ORDER BY started_at DESC LIMIT 50",c); var list=new List<Activity>(); await using var r=await cmd.ExecuteReaderAsync(); while(await r.ReadAsync()) list.Add(new(r.GetInt32(0),r.GetString(1),r.GetDouble(2),r.GetInt32(3),r.GetInt32(4),r.GetInt32(5),r.GetDateTime(6),r.GetDouble(7),r.GetDouble(8),r.GetInt32(9),r.GetString(10))); return list; }
    public async Task<IReadOnlyList<GameEvent>> GetEventsAsync(){ await using var c=await OpenAsync(); await using var cmd=new NpgsqlCommand("SELECT id,kind,title,description,at_meter,created_at,resolved FROM events ORDER BY created_at DESC LIMIT 30",c); var list=new List<GameEvent>(); await using var r=await cmd.ExecuteReaderAsync(); while(await r.ReadAsync()) list.Add(new(r.GetInt32(0),r.GetString(1),r.GetString(2),r.GetString(3),r.GetDouble(4),r.GetDateTime(5),r.GetBoolean(6))); return list; }
    public async Task<IReadOnlyList<Achievement>> GetAchievementsAsync(){ await using var c=await OpenAsync(); await using var cmd=new NpgsqlCommand("SELECT id,code,title,description,unlocked,unlocked_at FROM achievements ORDER BY id",c); var list=new List<Achievement>(); await using var r=await cmd.ExecuteReaderAsync(); while(await r.ReadAsync()) list.Add(new(r.GetInt32(0),r.GetString(1),r.GetString(2),r.GetString(3),r.GetBoolean(4),r.IsDBNull(5)?null:r.GetDateTime(5))); return list; }
    public async Task<object> GetWorldAsync() => new { regions=await GetRegionsAsync(), places=await GetPlacesAsync(), quests=await GetQuestsAsync() };
    public async Task<ProgressSummary> GetProgressAsync(){ var h=await GetHeroAsync(); var regions=await GetRegionsAsync(); var places=await GetPlacesAsync(); var quests=await GetQuestsAsync(); var ach=await GetAchievementsAsync(); var km=h.WorldMeters/1000.0; var current=regions.LastOrDefault(r=>km>=r.StartKm)?.Name ?? "Start"; var nextPlace=places.FirstOrDefault(p=>!p.Discovered); var nextQuest=quests.FirstOrDefault(q=>!q.Completed); return new(Math.Round(km,2), Math.Min(100, Math.Round(km/420.0*100,2)), places.Count(p=>p.Discovered), quests.Count(q=>q.Completed), ach.Count(a=>a.Unlocked), current, nextPlace?.Name ?? "Alle bekannten Orte entdeckt", Math.Max(0, ((nextQuest?.TargetKm ?? 420)-km)*1000)); }
    public async Task<WorldState> GetStateAsync() => new(await GetHeroAsync(), await GetRegionsAsync(), await GetPlacesAsync(), await GetQuestsAsync(), await GetActivitiesAsync(), await GetEventsAsync(), await GetAchievementsAsync(), FantasyWeather.Current(), await GetProgressAsync());
    public async Task ResetDemoAsync(){ await using var c=await OpenAsync(); await Exec(c,"TRUNCATE activities, events RESTART IDENTITY"); await Exec(c,"UPDATE quests SET completed=false"); await Exec(c,"UPDATE achievements SET unlocked=false, unlocked_at=null"); await Exec(c,"UPDATE hero SET level=1,xp=0,endurance=10,title='Pfadfinder',world_meters=0,streak_days=0 WHERE id=1"); }
}
