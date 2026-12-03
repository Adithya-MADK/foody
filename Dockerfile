FROM mcr.microsoft.com/dotnet/sdk:10.0 AS build
WORKDIR /src
COPY backend/Foody.Api/Foody.Api.csproj backend/Foody.Api/
RUN dotnet restore backend/Foody.Api
COPY backend/Foody.Api backend/Foody.Api
COPY shared shared
RUN dotnet publish backend/Foody.Api -c Release --no-restore -o /app/publish

FROM mcr.microsoft.com/dotnet/aspnet:10.0
WORKDIR /app
COPY --from=build /app/publish .
COPY mobile/assets/hero-burger.png assets/
COPY mobile/assets/*.jpg assets/
COPY mobile/assets/leaflet.js mobile/assets/leaflet.css assets/
COPY shared/catalog.json assets/catalog.json
COPY mobile/assets/photo-food assets/photo-food
ENV ASPNETCORE_HTTP_PORTS=8080 AssetsDirectory=/app/assets
RUN mkdir -p /app/wwwroot/uploads && chown -R $APP_UID:$APP_UID /app/wwwroot/uploads
USER $APP_UID
EXPOSE 8080
ENTRYPOINT ["dotnet", "Foody.Api.dll"]
