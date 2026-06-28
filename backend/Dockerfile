FROM mcr.microsoft.com/dotnet/sdk:10.0 AS build
WORKDIR /src
COPY Fantasy-Run.slnx ./
COPY backend/FantasyRun.Api/FantasyRun.Api.csproj backend/FantasyRun.Api/
RUN dotnet restore backend/FantasyRun.Api/FantasyRun.Api.csproj
COPY backend/FantasyRun.Api backend/FantasyRun.Api
RUN dotnet publish backend/FantasyRun.Api/FantasyRun.Api.csproj -c Release -o /app/publish /p:UseAppHost=false

FROM mcr.microsoft.com/dotnet/aspnet:10.0 AS runtime
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends curl && rm -rf /var/lib/apt/lists/*
ENV ASPNETCORE_URLS=http://+:8080
COPY --from=build /app/publish .
HEALTHCHECK --interval=30s --timeout=5s --start-period=25s --retries=3 CMD curl -fsS http://localhost:8080/health || exit 1
ENTRYPOINT ["dotnet", "FantasyRun.Api.dll"]
