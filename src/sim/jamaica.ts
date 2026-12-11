import * as THREE from "three";
import { fromUrl } from "geotiff";

/**
 * Jamaica geographic expansion for Airtransit Flight Simulator.
 * NMIA remains a separate, hand-built high-detail airport scene in world.ts.
 * This module supplies the island terrain beyond that local airport footprint.
 *
 * Elevation: public Copernicus DEM GLO-30 COG tiles, resampled for browser use.
 * This is a digital surface model, so vegetation and structures can affect height.
 * Rivers: Water Resources Authority of Jamaica centerlines.
 * Communities: 2022 preliminary community boundaries, drawn as ground-only patches.
 * Quarries: JAMMIA quarry point layers; scars are approximate visual placeholders.
 */

export interface JamaicaWorld {
  getGroundHeight: (x: number, z: number) => number;
  update: (aircraftX: number, aircraftZ: number) => void;
}

type RasterTile = {
  west: number; south: number; east: number; north: number;
  width: number; height: number; data: ArrayLike<number>; noData: number | null;
};

type ArcFeature = {
  attributes?: Record<string, unknown>;
  geometry?: { x?: number; y?: number; rings?: number[][][]; paths?: number[][][] };
};
type GeoPoint = { lon: number; lat: number };
type WorldPoint = { x: number; z: number };

const NMIA = { lon: -76.782, lat: 17.935 };
const METRES_PER_DEGREE = 111320;
const LON_METRES = METRES_PER_DEGREE * Math.cos(THREE.MathUtils.degToRad(NMIA.lat));
const SEA_LEVEL = -7;
const AIRPORT_HOLE = 1400;
const AIRPORT_BLEND = 2650;
// The overview mesh is deliberately coarse; nearby 8 km chunks provide the detail.
const GRID_X = 260;
const GRID_Z = 108;
const RASTER_SIZE = 1024;
const CHUNK_SIZE = 8000;
const CHUNK_RADIUS = 2;
const CHUNK_SURFACE_LIFT = 0.35;
const SATELLITE_ZOOM = 12;
const SATELLITE_OVERVIEW_ZOOM = 8;
const SATELLITE_RADIUS = CHUNK_SIZE * 1.75;
const RIVER_SEGMENT_LIMIT = 26000;

const COASTLINE: GeoPoint[] = [
  {lon:-78.37,lat:18.28},{lon:-78.31,lat:18.36},{lon:-78.22,lat:18.43},
  {lon:-78.10,lat:18.47},{lon:-77.97,lat:18.49},{lon:-77.84,lat:18.48},
  {lon:-77.70,lat:18.49},{lon:-77.55,lat:18.48},{lon:-77.42,lat:18.46},
  {lon:-77.29,lat:18.44},{lon:-77.16,lat:18.42},{lon:-77.04,lat:18.40},
  {lon:-76.91,lat:18.37},{lon:-76.82,lat:18.31},{lon:-76.73,lat:18.27},
  {lon:-76.63,lat:18.23},{lon:-76.53,lat:18.20},{lon:-76.43,lat:18.18},
  {lon:-76.33,lat:18.15},{lon:-76.26,lat:18.08},{lon:-76.20,lat:17.98},
  {lon:-76.18,lat:17.91},{lon:-76.23,lat:17.88},{lon:-76.32,lat:17.87},
  {lon:-76.42,lat:17.88},{lon:-76.53,lat:17.88},{lon:-76.63,lat:17.90},
  {lon:-76.73,lat:17.93},{lon:-76.82,lat:17.94},{lon:-76.88,lat:17.88},
  {lon:-76.97,lat:17.82},{lon:-77.08,lat:17.78},{lon:-77.20,lat:17.74},
  {lon:-77.32,lat:17.75},{lon:-77.43,lat:17.78},{lon:-77.55,lat:17.84},
  {lon:-77.67,lat:17.88},{lon:-77.80,lat:17.91},{lon:-77.92,lat:17.96},
  {lon:-78.02,lat:18.02},{lon:-78.14,lat:18.08},{lon:-78.25,lat:18.14},
  {lon:-78.33,lat:18.21}
];

const RIVER_SERVICE = "https://services6.arcgis.com/3R3y1KXaPJ9BFnsU/ArcGIS/rest/services/Ground_and_Surface_Water_Monitoring_Network__Jamaica_WFL1/FeatureServer/2";
const COMMUNITY_SERVICE = "https://services6.arcgis.com/3R3y1KXaPJ9BFnsU/ArcGIS/rest/services/JAMAICA_2022_COMMUNITIES___PRELIMINARY_WFL1/FeatureServer/0";
const LARGE_QUARRY_SERVICE = "https://services6.arcgis.com/3R3y1KXaPJ9BFnsU/ArcGIS/rest/services/JAMMIA_web_map/FeatureServer/12";
const QUARRY_SERVICE = "https://services6.arcgis.com/3R3y1KXaPJ9BFnsU/ArcGIS/rest/services/JAMMIA_web_map/FeatureServer/14";
const BOUNDARY_SERVICE = "https://services6.arcgis.com/3R3y1KXaPJ9BFnsU/ArcGIS/rest/services/ALL_JAMAICA_ADMIN_BND/FeatureServer/0";

const toWorld = (lon: number, lat: number): WorldPoint => ({
  x: (lon - NMIA.lon) * LON_METRES,
  z: (NMIA.lat - lat) * METRES_PER_DEGREE
});
const toGeo = (x: number, z: number): GeoPoint => ({
  lon: NMIA.lon + x / LON_METRES,
  lat: NMIA.lat - z / METRES_PER_DEGREE
});
let landPolygons: WorldPoint[][] = [COASTLINE.map(point => toWorld(point.lon, point.lat))];

function pointInRing(x:number,z:number,polygon:WorldPoint[]):boolean {
  let inside=false;
  for(let i=0,j=polygon.length-1;i<polygon.length;j=i++){
    const a=polygon[i],b=polygon[j];
    const crosses=(a.z>z)!==(b.z>z)
      &&x<((b.x-a.x)*(z-a.z))/((b.z-a.z)||1e-9)+a.x;
    if(crosses)inside=!inside;
  }
  return inside;
}

function insideIsland(x:number,z:number):boolean {
  return landPolygons.some(polygon=>pointInRing(x,z,polygon));
}

function extractIslandBoundaries(features:ArcFeature[]):WorldPoint[][] {
  const polygons:WorldPoint[][]=[];
  for(const feature of features){
    const rings=feature.geometry?.rings||[];
    if(!rings.length)continue;
    let largest:number[][]|null=null;
    let largestArea=0;
    for(const ring of rings){
      if(!ring||ring.length<10)continue;
      let area=0;
      for(let i=0;i<ring.length-1;i++){
        area+=ring[i][0]*ring[i+1][1]-ring[i+1][0]*ring[i][1];
      }
      if(Math.abs(area)>largestArea){largestArea=Math.abs(area);largest=ring;}
    }
    if(!largest)continue;
    const polygon=largest.map(point=>toWorld(Number(point[0]),Number(point[1])));
    if(polygon.length>=10)polygons.push(polygon);
  }
  return polygons;
}

function smoothstep(a: number, b: number, value: number): number {
  const t = THREE.MathUtils.clamp((value - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
}
function gaussian(lon: number, lat: number, cx: number, cy: number, sx: number, sy: number, amplitude: number): number {
  const dx = (lon - cx) / sx, dy = (lat - cy) / sy;
  return amplitude * Math.exp(-0.5 * (dx * dx + dy * dy));
}
function fallbackRelief(lon: number, lat: number): number {
  const peaks =
    gaussian(lon,lat,-76.58,18.06,0.13,0.115,2210) +
    gaussian(lon,lat,-76.43,18.22,0.10,0.15,1460) +
    gaussian(lon,lat,-77.67,18.31,0.24,0.17,780) +
    gaussian(lon,lat,-77.77,18.04,0.20,0.10,820) +
    gaussian(lon,lat,-77.10,18.34,0.22,0.10,610) +
    gaussian(lon,lat,-77.52,18.12,0.18,0.09,560) +
    gaussian(lon,lat,-77.15,18.13,0.40,0.12,470);
  const rolling = 25 + 26 * Math.sin(lon * 31.1) * Math.cos(lat * 38.7)
    + 18 * Math.sin((lon + lat) * 74) + 11 * Math.cos((lon - lat) * 119);
  return THREE.MathUtils.clamp(Math.max(0,rolling) * (lat < 17.96 ? 0.82 : 1) + peaks, 0, 2256);
}

function seeded(seed: number): () => number {
  let value = seed >>> 0;
  return () => {
    value = (value * 1664525 + 1013904223) >>> 0;
    return value / 4294967296;
  };
}

function tilePart(value: number, latitude: boolean): string {
  const direction = latitude ? (value >= 0 ? "N" : "S") : (value >= 0 ? "E" : "W");
  return direction + Math.abs(value).toString().padStart(2,"0") + "_00";
}
function tileKey(lat: number, lon: number): string {
  return String(Math.floor(lat)) + ":" + String(Math.floor(lon));
}


const satelliteTileCache = new Map<string, Promise<HTMLImageElement | null>>();

function mercatorTileX(longitude: number, zoom: number): number {
  return ((longitude + 180) / 360) * 2 ** zoom;
}
function mercatorTileY(latitude: number, zoom: number): number {
  const clipped = THREE.MathUtils.clamp(latitude, -85.05112878, 85.05112878);
  const radians = THREE.MathUtils.degToRad(clipped);
  return ((1 - Math.asinh(Math.tan(radians)) / Math.PI) / 2) * 2 ** zoom;
}
function mercatorTileLatitude(tileY: number, zoom: number): number {
  const n = Math.PI - (2 * Math.PI * tileY) / 2 ** zoom;
  return THREE.MathUtils.radToDeg(Math.atan(Math.sinh(n)));
}
function loadSatelliteTile(zoom: number, x: number, y: number): Promise<HTMLImageElement | null> {
  const scale = 2 ** zoom;
  const wrappedX = ((x % scale) + scale) % scale;
  const key = zoom + "/" + y + "/" + wrappedX;
  const cached = satelliteTileCache.get(key);
  if (cached) return cached;
  const promise = new Promise<HTMLImageElement | null>((resolve) => {
    const image = new Image();
    image.crossOrigin = "anonymous";
    image.onload = () => resolve(image);
    image.onerror = () => resolve(null);
    image.src = "https://services.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/"
      + zoom + "/" + y + "/" + wrappedX;
  });
  satelliteTileCache.set(key, promise);
  // Keep the decoded image cache bounded during long flights across the island.
  while (satelliteTileCache.size > 96) {
    const oldestKey = satelliteTileCache.keys().next().value;
    if (oldestKey === undefined) break;
    satelliteTileCache.delete(oldestKey);
  }
  return promise;
}
async function makeSatelliteChunkTexture(
  minX: number, maxX: number, minZ: number, maxZ: number, zoom: number
): Promise<THREE.CanvasTexture | null> {
  const west = toGeo(minX, (minZ + maxZ) * 0.5).lon;
  const east = toGeo(maxX, (minZ + maxZ) * 0.5).lon;
  const north = toGeo((minX + maxX) * 0.5, minZ).lat;
  const south = toGeo((minX + maxX) * 0.5, maxZ).lat;
  if (!(east > west) || !(north > south)) return null;
  const xStart = Math.floor(mercatorTileX(west, zoom));
  const xEnd = Math.floor(mercatorTileX(east - 1e-9, zoom));
  const yStart = Math.floor(mercatorTileY(north, zoom));
  const yEnd = Math.floor(mercatorTileY(south + 1e-9, zoom));
  const size = 512;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext("2d");
  if (!context) return null;
  context.fillStyle = "#617650";
  context.fillRect(0, 0, size, size);
  const tasks: Array<Promise<{ image: HTMLImageElement | null; x: number; y: number }>> = [];
  for (let y = yStart; y <= yEnd; y++) {
    for (let x = xStart; x <= xEnd; x++) {
      tasks.push(loadSatelliteTile(zoom, x, y).then(image => ({ image, x, y })));
    }
  }
  const tiles = await Promise.all(tasks);
  let drawn = 0;
  for (const tile of tiles) {
    if (!tile.image) continue;
    const tileWest = (tile.x / 2 ** zoom) * 360 - 180;
    const tileEast = ((tile.x + 1) / 2 ** zoom) * 360 - 180;
    const tileNorth = mercatorTileLatitude(tile.y, zoom);
    const tileSouth = mercatorTileLatitude(tile.y + 1, zoom);
    const left = ((tileWest - west) / (east - west)) * size;
    const right = ((tileEast - west) / (east - west)) * size;
    const top = ((north - tileNorth) / (north - south)) * size;
    const bottom = ((north - tileSouth) / (north - south)) * size;
    context.drawImage(tile.image, left, top, right - left, bottom - top);
    drawn++;
  }
  if (!drawn) return null;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}

async function loadElevationTiles(): Promise<Map<string,RasterTile>> {
  const tiles = new Map<string,RasterTile>();
  const latitudes = [17,18], longitudes = [-79,-78,-77];
  await Promise.all(latitudes.flatMap(lat => longitudes.map(async lon => {
    const folder = "Copernicus_DSM_COG_10_" + tilePart(lat,true) + "_" + tilePart(lon,false) + "_DEM";
    const url = "https://copernicus-dem-30m.s3.eu-central-1.amazonaws.com/" + folder + "/" + folder + ".tif";
    try {
      const tiff = await fromUrl(url);
      const image = await tiff.getImage();
      const bounds = image.getBoundingBox();
      const rasters = await image.readRasters({width:RASTER_SIZE,height:RASTER_SIZE,interleave:true});
      const data = rasters as unknown as ArrayLike<number>;
      if (data.length < RASTER_SIZE * RASTER_SIZE) return;
      const rawNoData = image.getGDALNoData();
      const parsedNoData = rawNoData === null ? null : Number(rawNoData);
      tiles.set(tileKey(lat,lon),{
        west:bounds[0],south:bounds[1],east:bounds[2],north:bounds[3],
        width:RASTER_SIZE,height:RASTER_SIZE,data,
        noData:parsedNoData !== null && Number.isFinite(parsedNoData) ? parsedNoData : null
      });
    } catch (error) {
      console.warn("[Airtransit] Jamaica elevation tile " + folder + " unavailable.",error);
    }
  })));
  return tiles;
}

function rasterSample(tile: RasterTile,lon: number,lat: number): number | null {
  if(lon<tile.west||lon>tile.east||lat<tile.south||lat>tile.north)return null;
  const px=THREE.MathUtils.clamp(((lon-tile.west)/(tile.east-tile.west))*(tile.width-1),0,tile.width-1);
  const py=THREE.MathUtils.clamp(((tile.north-lat)/(tile.north-tile.south))*(tile.height-1),0,tile.height-1);
  const x0=Math.floor(px),y0=Math.floor(py),x1=Math.min(tile.width-1,x0+1),y1=Math.min(tile.height-1,y0+1);
  const tx=px-x0,ty=py-y0;
  const read=(x:number,y:number):number|null=>{
    const value=Number(tile.data[y*tile.width+x]);
    if(!Number.isFinite(value)||(tile.noData!==null&&Math.abs(value-tile.noData)<0.001))return null;
    return value;
  };
  const a=read(x0,y0),b=read(x1,y0),c=read(x0,y1),d=read(x1,y1);
  if(a===null||b===null||c===null||d===null){
    const valid=[a,b,c,d].filter((v):v is number=>v!==null);
    return valid.length?valid.reduce((sum,v)=>sum+v,0)/valid.length:null;
  }
  return THREE.MathUtils.lerp(THREE.MathUtils.lerp(a,b,tx),THREE.MathUtils.lerp(c,d,tx),ty);
}

function makeTexture(size:number,base:[number,number,number],seed:number,urban=false):THREE.CanvasTexture {
  const canvas=document.createElement("canvas");
  canvas.width=size;canvas.height=size;
  const ctx=canvas.getContext("2d");
  if(!ctx)throw new Error("Could not create Jamaica ground texture");
  const rand=seeded(seed);
  const image=ctx.createImageData(size,size);
  for(let i=0;i<image.data.length;i+=4){
    const n=(rand()-0.5)*(urban?48:28);
    image.data[i]=base[0]+n;
    image.data[i+1]=base[1]+n;
    image.data[i+2]=base[2]+n*0.6;
    image.data[i+3]=255;
  }
  ctx.putImageData(image,0,0);
  const colors=urban?["#a99c82","#777f66","#b6a98d","#666f5d","#8d8b74","#c0b18e"]:["rgba(174,157,112,0.18)","rgba(22,49,29,0.2)"];
  for(let i=0;i<(urban?680:850);i++){
    ctx.fillStyle=colors[Math.floor(rand()*colors.length)];
    const w=urban?1+rand()*5:2+rand()*9;
    const h=urban?1+rand()*5:1+rand()*5;
    ctx.fillRect(rand()*size,rand()*size,w,h);
  }
  const texture=new THREE.CanvasTexture(canvas);
  texture.wrapS=THREE.RepeatWrapping;texture.wrapT=THREE.RepeatWrapping;
  texture.colorSpace=THREE.SRGBColorSpace;texture.anisotropy=4;
  return texture;
}

function heightColor(height:number,lat:number,target:THREE.Color):THREE.Color {
  if(height>1650)target.setHex(0x728071);
  else if(height>1100)target.setHex(0x536e4e);
  else if(height>500)target.setHex(0x59784a);
  else if(lat<17.96)target.setHex(0x9a906c);
  else if(lat>18.28)target.setHex(0x52784b);
  else target.setHex(0x6b8556);
  if(lat<17.91&&height<180)target.setHex(0xb2a27e);
  return target;
}

function surfaceNormal(getHeight:(x:number,z:number)=>number,x:number,z:number):THREE.Vector3 {
  const step=90;
  const dx=getHeight(x+step,z)-getHeight(x-step,z);
  const dz=getHeight(x,z+step)-getHeight(x,z-step);
  return new THREE.Vector3(-dx/(2*step),1,-dz/(2*step)).normalize();
}

async function queryLayer(service:string,fields:string,pageSize=1500):Promise<ArcFeature[]> {
  const all:ArcFeature[]=[];
  for(let offset=0;offset<8000;offset+=pageSize){
    const url=new URL(service+"/query");
    url.searchParams.set("where","1=1");
    url.searchParams.set("outFields",fields);
    url.searchParams.set("returnGeometry","true");
    url.searchParams.set("outSR","4326");
    url.searchParams.set("f","json");
    url.searchParams.set("resultRecordCount",String(pageSize));
    url.searchParams.set("resultOffset",String(offset));
    const response=await fetch(url.toString(),{mode:"cors",credentials:"omit",cache:"force-cache"});
    if(!response.ok)throw new Error("Jamaica GIS request failed ("+response.status+")");
    const payload=await response.json() as {features?:ArcFeature[];exceededTransferLimit?:boolean;error?:{message?:string}};
    if(payload.error)throw new Error(payload.error.message||"Jamaica GIS query failed");
    const page=payload.features||[];
    all.push(...page);
    if(page.length<pageSize||!payload.exceededTransferLimit)break;
  }
  return all;
}

function communityCenter(feature:ArcFeature):GeoPoint|null {
  const geometry=feature.geometry;
  if(!geometry)return null;
  if(Number.isFinite(geometry.x)&&Number.isFinite(geometry.y))return {lon:Number(geometry.x),lat:Number(geometry.y)};
  const ring=geometry.rings?.[0];
  if(!ring||ring.length<3)return null;
  let area=0,cx=0,cy=0;
  for(let i=0;i<ring.length-1;i++){
    const p=ring[i],q=ring[i+1],cross=p[0]*q[1]-q[0]*p[1];
    area+=cross;cx+=(p[0]+q[0])*cross;cy+=(p[1]+q[1])*cross;
  }
  if(Math.abs(area)<1e-12){
    const count=Math.max(1,ring.length-1);
    return {lon:ring.slice(0,-1).reduce((s,p)=>s+p[0],0)/count,lat:ring.slice(0,-1).reduce((s,p)=>s+p[1],0)/count};
  }
  return {lon:cx/(3*area),lat:cy/(3*area)};
}

function addCommunityPatches(scene:THREE.Scene,features:ArcFeature[],getHeight:(x:number,z:number)=>number):void {
  const settlements:Array<{world:WorldPoint;population:number;radius:number}>=[];
  for(const feature of features){
    const center=communityCenter(feature);
    if(!center)continue;
    const world=toWorld(center.lon,center.lat);
    if(!insideIsland(world.x,world.z))continue;
    const population=Math.max(0,Number(feature.attributes?.SUM_Popula)||0);
    const radius=THREE.MathUtils.clamp(Math.sqrt(Math.max(population,350))*7.2,115,2100);
    settlements.push({world,population,radius});
  }
  if(!settlements.length)return;
  const material=new THREE.MeshStandardMaterial({
    map:makeTexture(128,[140,140,114],772018,true),
    color:0xd0c2a3,roughness:1,transparent:true,opacity:0.66,depthWrite:false,
    side:THREE.DoubleSide,polygonOffset:true,polygonOffsetFactor:-1
  });
  const patches=new THREE.InstancedMesh(new THREE.CircleGeometry(1,20),material,settlements.length);
  patches.name="Jamaica community satellite placeholders";
  patches.castShadow=false;patches.receiveShadow=false;
  const dummy=new THREE.Object3D(),zAxis=new THREE.Vector3(0,0,1),tint=new THREE.Color();
  settlements.forEach((item,index)=>{
    const x=item.world.x,z=item.world.z;
    dummy.position.set(x,getHeight(x,z)+4.5,z);
    dummy.quaternion.setFromUnitVectors(zAxis,surfaceNormal(getHeight,x,z));
    dummy.scale.set(item.radius*(item.population>12000?1.22:0.88),item.radius*(0.72+(index%5)*0.045),1);
    dummy.rotateZ((index*2.399963)%(Math.PI*2));
    dummy.updateMatrix();patches.setMatrixAt(index,dummy.matrix);
    tint.setHex(item.population>14000?0xc4ad8d:0xa7a88a);
    patches.setColorAt(index,tint);
  });
  patches.instanceMatrix.needsUpdate=true;
  if(patches.instanceColor)patches.instanceColor.needsUpdate=true;
  scene.add(patches);
}

function riverWidth(name:string):number {
  return /black river|rio grande|minho|cobre|hope river|martha brae|great river|white river|yallahs|plantain garden|bogue|cabarita|negril|milk river/i.test(name)?16:6.5;
}

function addRivers(scene:THREE.Scene,features:ArcFeature[],getHeight:(x:number,z:number)=>number):void {
  const vertices:number[]=[],indices:number[]=[];
  let segmentCount=0;
  const addPath=(path:number[][],width:number)=>{
    let sampled:WorldPoint[]=[],previous:WorldPoint|null=null;
    const flush=()=>{
      if(sampled.length<2){sampled=[];return;}
      for(let i=0;i<sampled.length-1&&segmentCount<RIVER_SEGMENT_LIMIT;i++){
        const a=sampled[i],b=sampled[i+1],dx=b.x-a.x,dz=b.z-a.z,len=Math.hypot(dx,dz);
        if(len<2)continue;
        const sx=(-dz/len)*width*0.5,sz=(dx/len)*width*0.5,base=vertices.length/3;
        const ha=getHeight(a.x,a.z)+1.05,hb=getHeight(b.x,b.z)+1.05;
        vertices.push(a.x+sx,ha,a.z+sz,a.x-sx,ha,a.z-sz,b.x+sx,hb,b.z+sz,b.x-sx,hb,b.z-sz);
        indices.push(base,base+2,base+1,base+2,base+3,base+1);
        segmentCount++;
      }
      sampled=[];
    };
    path.forEach((coordinate,index)=>{
      if(!coordinate||coordinate.length<2)return;
      const point=toWorld(Number(coordinate[0]),Number(coordinate[1]));
      if(!insideIsland(point.x,point.z)){flush();previous=null;return;}
      if(!previous||Math.hypot(point.x-previous.x,point.z-previous.z)>=180||index===path.length-1){
        sampled.push(point);previous=point;
      }
    });
    flush();
  };
  for(const feature of features){
    if(segmentCount>=RIVER_SEGMENT_LIMIT)break;
    const name=String(feature.attributes?.Name||"");
    for(const path of feature.geometry?.paths||[])addPath(path,riverWidth(name));
  }
  if(!vertices.length)return;
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute("position",new THREE.Float32BufferAttribute(vertices,3));
  geometry.setIndex(indices);geometry.computeVertexNormals();
  const rivers=new THREE.Mesh(geometry,new THREE.MeshStandardMaterial({
    color:0x367d91,roughness:0.28,metalness:0.04,side:THREE.DoubleSide
  }));
  rivers.name="Jamaica rivers and seasonal waterways - WRA";
  rivers.castShadow=false;rivers.receiveShadow=false;
  scene.add(rivers);
}

function addQuarryScars(scene:THREE.Scene,large:ArcFeature[],general:ArcFeature[],getHeight:(x:number,z:number)=>number):void {
  const sites:Array<{point:WorldPoint;radius:number;limestone:boolean}>=[];
  const collect=(features:ArcFeature[],isLarge:boolean)=>{
    for(const feature of features){
      const geometry=feature.geometry;
      if(!geometry||!Number.isFinite(geometry.x)||!Number.isFinite(geometry.y))continue;
      const point=toWorld(Number(geometry.x),Number(geometry.y));
      if(!insideIsland(point.x,point.z))continue;
      if(sites.some(site=>Math.hypot(site.point.x-point.x,site.point.z-point.z)<230))continue;
      const material=String(feature.attributes?.q_mtrl||feature.attributes?.mtrl||feature.attributes?.Comments||"").toLowerCase();
      sites.push({point,radius:isLarge?540:270,limestone:/limestone|marble|sand|stone|aggregate/i.test(material)});
    }
  };
  collect(large,true);collect(general,false);
  if(!sites.length)return;
  const discMaterial=new THREE.MeshStandardMaterial({color:0x986f50,roughness:1,transparent:true,opacity:0.82,depthWrite:false,side:THREE.DoubleSide});
  const rimMaterial=new THREE.MeshStandardMaterial({color:0xb5a58d,roughness:1,transparent:true,opacity:0.77,depthWrite:false,side:THREE.DoubleSide});
  const discs=new THREE.InstancedMesh(new THREE.CircleGeometry(1,22),discMaterial,sites.length);
  const rims=new THREE.InstancedMesh(new THREE.RingGeometry(0.58,1,22),rimMaterial,sites.length);
  discs.name="Approximate Jamaica quarry and mineout scars";rims.name="Quarry excavation rims";
  const dummy=new THREE.Object3D(),zAxis=new THREE.Vector3(0,0,1),discTint=new THREE.Color(),rimTint=new THREE.Color();
  sites.forEach((site,index)=>{
    const x=site.point.x,z=site.point.z,r=site.radius*(0.78+(index%4)*0.12);
    dummy.position.set(x,getHeight(x,z)+5.5,z);
    dummy.quaternion.setFromUnitVectors(zAxis,surfaceNormal(getHeight,x,z));
    dummy.rotateZ(index*1.71);dummy.scale.set(r,r*(0.72+(index%3)*0.12),1);
    dummy.updateMatrix();discs.setMatrixAt(index,dummy.matrix);rims.setMatrixAt(index,dummy.matrix);
    discTint.setHex(site.limestone?0xb3a893:0x9a6846);
    rimTint.setHex(site.limestone?0xd1c5aa:0x88664c);
    discs.setColorAt(index,discTint);rims.setColorAt(index,rimTint);
  });
  discs.instanceMatrix.needsUpdate=true;rims.instanceMatrix.needsUpdate=true;
  if(discs.instanceColor)discs.instanceColor.needsUpdate=true;
  if(rims.instanceColor)rims.instanceColor.needsUpdate=true;
  scene.add(discs,rims);
}


export function createJamaicaWorld(scene:THREE.Scene,localAirportHeight:(x:number,z:number)=>number):JamaicaWorld {
  const staticBounds=landPolygons.flat();
  const minX=Math.min(...staticBounds.map(p=>p.x))-5000,maxX=Math.max(...staticBounds.map(p=>p.x))+5000;
  const minZ=Math.min(...staticBounds.map(p=>p.z))-5000,maxZ=Math.max(...staticBounds.map(p=>p.z))+5000;
  const centerX=(minX+maxX)/2,centerZ=(minZ+maxZ)/2;
  const demTiles=new Map<string,RasterTile>();
  const sampleBase=(lon:number,lat:number):number=>{
    const tile=demTiles.get(tileKey(lat,lon));
    const height=tile?rasterSample(tile,lon,lat):null;
    return height!==null&&height>=-5&&height<9000?height:fallbackRelief(lon,lat);
  };
  const getGroundHeight=(x:number,z:number):number=>{
    if(!insideIsland(x,z))return SEA_LEVEL;
    const geo=toGeo(x,z),base=sampleBase(geo.lon,geo.lat),distance=Math.hypot(x,z);
    if(distance<=AIRPORT_HOLE)return localAirportHeight(x,z);
    const airportBlend=1-smoothstep(AIRPORT_HOLE,AIRPORT_BLEND,distance);
    return THREE.MathUtils.lerp(base,localAirportHeight(x,z),airportBlend);
  };

  const ocean=new THREE.Mesh(new THREE.PlaneGeometry(520000,520000),new THREE.MeshStandardMaterial({
    color:0x28697d,roughness:0.34,metalness:0.08
  }));
  ocean.name="Caribbean Sea around Jamaica";
  ocean.rotation.x=-Math.PI/2;
  ocean.position.set(centerX,SEA_LEVEL,centerZ);
  ocean.receiveShadow=false;
  scene.add(ocean);

  // A low-cost full-island overview stays visible while detailed chunks stream near the aircraft.
  const count=(GRID_X+1)*(GRID_Z+1);
  const positions=new Float32Array(count*3),colors=new Float32Array(count*3),uvs=new Float32Array(count*2);
  const tint=new THREE.Color();
  for(let row=0;row<=GRID_Z;row++){
    for(let col=0;col<=GRID_X;col++){
      const index=row*(GRID_X+1)+col;
      const x=THREE.MathUtils.lerp(minX,maxX,col/GRID_X);
      const z=THREE.MathUtils.lerp(minZ,maxZ,row/GRID_Z);
      const geo=toGeo(x,z),land=insideIsland(x,z);
      const height=land?getGroundHeight(x,z):SEA_LEVEL;
      positions[index*3]=x;
      positions[index*3+1]=height;
      positions[index*3+2]=z;
      heightColor(height,geo.lat,tint);
      colors[index*3]=tint.r;
      colors[index*3+1]=tint.g;
      colors[index*3+2]=tint.b;
      uvs[index*2]=(x-minX)/3600;
      uvs[index*2+1]=(z-minZ)/3600;
    }
  }
  const buildOverviewIndices=():number[]=>{
    const indices:number[]=[];
    for(let row=0;row<GRID_Z;row++){
      for(let col=0;col<GRID_X;col++){
        const x=THREE.MathUtils.lerp(minX,maxX,(col+0.5)/GRID_X);
        const z=THREE.MathUtils.lerp(minZ,maxZ,(row+0.5)/GRID_Z);
        if(!insideIsland(x,z)||Math.hypot(x,z)<AIRPORT_HOLE)continue;
        const a=row*(GRID_X+1)+col,b=a+1,c=a+GRID_X+1,d=c+1;
        indices.push(a,c,b,b,c,d);
      }
    }
    return indices;
  };
  const terrainGeometry=new THREE.BufferGeometry();
  terrainGeometry.setAttribute("position",new THREE.BufferAttribute(positions,3));
  terrainGeometry.setAttribute("color",new THREE.BufferAttribute(colors,3));
  terrainGeometry.setAttribute("uv",new THREE.BufferAttribute(uvs,2));
  terrainGeometry.setIndex(buildOverviewIndices());
  terrainGeometry.computeVertexNormals();
  terrainGeometry.computeBoundingSphere();
  const baseTexture=makeTexture(256,[54,78,45],209841);
  const overviewMaterial=new THREE.MeshStandardMaterial({
    map:baseTexture,roughness:1,metalness:0,vertexColors:true,side:THREE.DoubleSide
  });
  const island=new THREE.Mesh(terrainGeometry,overviewMaterial);
  island.name="Jamaica - satellite island overview terrain";
  island.castShadow=false;
  island.receiveShadow=false;
  island.frustumCulled=false;
  scene.add(island);

  // A small low-zoom satellite mosaic covers the whole island; close chunks replace
  // it with sharper imagery as the aircraft approaches those areas.
  void makeSatelliteChunkTexture(minX,maxX,minZ,maxZ,SATELLITE_OVERVIEW_ZOOM).then(texture=>{
    if(!texture)return;
    const colorAttribute=terrainGeometry.getAttribute("color") as THREE.BufferAttribute;
    for(let i=0;i<colorAttribute.count;i++)colorAttribute.setXYZ(i,1,1,1);
    colorAttribute.needsUpdate=true;
    overviewMaterial.map=texture;
    overviewMaterial.needsUpdate=true;
    console.info("[Airtransit] Jamaica satellite overview imagery loaded.");
  }).catch(error=>console.warn("[Airtransit] Jamaica overview imagery unavailable; using terrain texture.",error));

  type ActiveChunk={
    key:string;
    minX:number;
    maxX:number;
    minZ:number;
    maxZ:number;
    segments:number;
    revision:number;
    mesh:THREE.Mesh;
    material:THREE.MeshStandardMaterial;
    satelliteTexture:THREE.CanvasTexture|null;
    satelliteRequested:boolean;
  };
  const chunks=new Map<string,ActiveChunk>();
  let terrainRevision=0;
  let lastChunkColumn=Number.NaN;
  let lastChunkRow=Number.NaN;
  let lastUpdateX=0;
  let lastUpdateZ=0;

  const refreshOverview=()=>{
    const position=terrainGeometry.getAttribute("position") as THREE.BufferAttribute;
    const colorAttribute=terrainGeometry.getAttribute("color") as THREE.BufferAttribute;
    const p=position.array as Float32Array,c=colorAttribute.array as Float32Array;
    const color=new THREE.Color();
    for(let i=0;i<count;i++){
      const x=p[i*3],z=p[i*3+2],geo=toGeo(x,z);
      const height=insideIsland(x,z)?getGroundHeight(x,z):SEA_LEVEL;
      p[i*3+1]=height;
      heightColor(height,geo.lat,color);
      c[i*3]=color.r;
      c[i*3+1]=color.g;
      c[i*3+2]=color.b;
    }
    position.needsUpdate=true;
    colorAttribute.needsUpdate=true;
    terrainGeometry.setIndex(buildOverviewIndices());
    terrainGeometry.computeVertexNormals();
    terrainGeometry.computeBoundingSphere();
  };

  const chunkTouchesLand=(x0:number,x1:number,z0:number,z1:number):boolean=>{
    const mx=(x0+x1)*0.5,mz=(z0+z1)*0.5;
    const samples:Array<[number,number]>=[
      [mx,mz],[x0,z0],[x1,z0],[x0,z1],[x1,z1],[mx,z0],[mx,z1],[x0,mz],[x1,mz]
    ];
    if(samples.some(([x,z])=>insideIsland(x,z)&&Math.hypot(x,z)>AIRPORT_HOLE))return true;
    return landPolygons.some(polygon=>polygon.some(point=>
      point.x>=x0&&point.x<=x1&&point.z>=z0&&point.z<=z1
    ));
  };

  const disposeChunk=(record:ActiveChunk)=>{
    scene.remove(record.mesh);
    record.mesh.geometry.dispose();
    if(record.satelliteTexture)record.satelliteTexture.dispose();
    record.material.dispose();
  };

  const buildChunk=(key:string,x0:number,x1:number,z0:number,z1:number,segments:number):ActiveChunk|null=>{
    const side=segments+1;
    const vertexCount=side*side;
    const chunkPositions=new Float32Array(vertexCount*3);
    const chunkColors=new Float32Array(vertexCount*3);
    const chunkUvs=new Float32Array(vertexCount*2);
    const color=new THREE.Color();
    for(let row=0;row<=segments;row++){
      for(let col=0;col<=segments;col++){
        const index=row*side+col;
        const x=THREE.MathUtils.lerp(x0,x1,col/segments);
        const z=THREE.MathUtils.lerp(z0,z1,row/segments);
        const geo=toGeo(x,z);
        const height=getGroundHeight(x,z);
        chunkPositions[index*3]=x;
        chunkPositions[index*3+1]=height+CHUNK_SURFACE_LIFT;
        chunkPositions[index*3+2]=z;
        heightColor(height,geo.lat,color);
        chunkColors[index*3]=color.r;
        chunkColors[index*3+1]=color.g;
        chunkColors[index*3+2]=color.b;
        chunkUvs[index*2]=col/segments;
        chunkUvs[index*2+1]=1-row/segments;
      }
    }
    const indices:number[]=[];
    for(let row=0;row<segments;row++){
      for(let col=0;col<segments;col++){
        const x=THREE.MathUtils.lerp(x0,x1,(col+0.5)/segments);
        const z=THREE.MathUtils.lerp(z0,z1,(row+0.5)/segments);
        if(!insideIsland(x,z)||Math.hypot(x,z)<AIRPORT_HOLE)continue;
        const a=row*side+col,b=a+1,c=a+side,d=c+1;
        indices.push(a,c,b,b,c,d);
      }
    }
    if(!indices.length)return null;
    const geometry=new THREE.BufferGeometry();
    geometry.setAttribute("position",new THREE.BufferAttribute(chunkPositions,3));
    geometry.setAttribute("color",new THREE.BufferAttribute(chunkColors,3));
    geometry.setAttribute("uv",new THREE.BufferAttribute(chunkUvs,2));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    geometry.computeBoundingSphere();
    const material=new THREE.MeshStandardMaterial({
      map:baseTexture,roughness:1,metalness:0,vertexColors:true,
      polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1,
      side:THREE.DoubleSide
    });
    const mesh=new THREE.Mesh(geometry,material);
    mesh.name="Jamaica streamed terrain chunk "+key;
    mesh.castShadow=false;
    mesh.receiveShadow=false;
    mesh.frustumCulled=true;
    scene.add(mesh);
    return {
      key,minX:x0,maxX:x1,minZ:z0,maxZ:z1,segments,revision:terrainRevision,
      mesh,material,satelliteTexture:null,satelliteRequested:false
    };
  };

  const requestSatelliteImagery=(record:ActiveChunk)=>{
    if(record.satelliteRequested)return;
    record.satelliteRequested=true;
    void makeSatelliteChunkTexture(record.minX,record.maxX,record.minZ,record.maxZ,SATELLITE_ZOOM)
      .then(texture=>{
        if(!texture)return;
        if(chunks.get(record.key)!==record){
          texture.dispose();
          return;
        }
        const colorAttribute=record.mesh.geometry.getAttribute("color") as THREE.BufferAttribute;
        for(let i=0;i<colorAttribute.count;i++)colorAttribute.setXYZ(i,1,1,1);
        colorAttribute.needsUpdate=true;
        record.material.map=texture;
        record.material.needsUpdate=true;
        record.satelliteTexture=texture;
      })
      .catch(error=>console.warn("[Airtransit] Satellite imagery chunk unavailable:",record.key,error));
  };

  const updateChunks=(aircraftX:number,aircraftZ:number,force=false)=>{
    const column=Math.floor((aircraftX-minX)/CHUNK_SIZE);
    const row=Math.floor((aircraftZ-minZ)/CHUNK_SIZE);
    if(!force&&column===lastChunkColumn&&row===lastChunkRow
      &&Math.hypot(aircraftX-lastUpdateX,aircraftZ-lastUpdateZ)<2500)return;
    const required=new Set<string>();
    for(let dz=-CHUNK_RADIUS;dz<=CHUNK_RADIUS;dz++){
      for(let dx=-CHUNK_RADIUS;dx<=CHUNK_RADIUS;dx++){
        const chunkColumn=column+dx,chunkRow=row+dz;
        const x0=minX+chunkColumn*CHUNK_SIZE,z0=minZ+chunkRow*CHUNK_SIZE;
        if(x0>=maxX||z0>=maxZ||x0+CHUNK_SIZE<=minX||z0+CHUNK_SIZE<=minZ)continue;
        const x1=Math.min(maxX,x0+CHUNK_SIZE),z1=Math.min(maxZ,z0+CHUNK_SIZE);
        if(!chunkTouchesLand(x0,x1,z0,z1))continue;
        const key=chunkColumn+":"+chunkRow;
        required.add(key);
        const centerChunkX=(x0+x1)*0.5,centerChunkZ=(z0+z1)*0.5;
        const distance=Math.hypot(centerChunkX-aircraftX,centerChunkZ-aircraftZ);
        const segments=distance<CHUNK_SIZE*1.2?64:distance<CHUNK_SIZE*2.2?32:16;
        let record=chunks.get(key);
        if(!record||record.segments!==segments||record.revision!==terrainRevision){
          if(record){
            disposeChunk(record);
            chunks.delete(key);
          }
          record=buildChunk(key,x0,x1,z0,z1,segments)||undefined;
          if(record)chunks.set(key,record);
        }
        if(record&&distance<=SATELLITE_RADIUS)requestSatelliteImagery(record);
      }
    }
    for(const [key,record] of chunks){
      if(!required.has(key)){
        disposeChunk(record);
        chunks.delete(key);
      }
    }
    lastChunkColumn=column;
    lastChunkRow=row;
    lastUpdateX=aircraftX;
    lastUpdateZ=aircraftZ;
  };

  updateChunks(0,0,true);

  // DEM, coastline and optional GIS overlays load independently so one slow service
  // cannot delay terrain refinement or imagery for the whole island.
  void loadElevationTiles().then(tiles=>{
    if(tiles.size){
      tiles.forEach((tile,key)=>demTiles.set(key,tile));
      terrainRevision++;
      refreshOverview();
      updateChunks(lastUpdateX,lastUpdateZ,true);
      console.info("[Airtransit] Jamaica DEM loaded: "+demTiles.size+" Copernicus GLO-30 tiles at "+RASTER_SIZE+" samples per side.");
    }else{
      console.warn("[Airtransit] Jamaica terrain is using procedural relief fallback.");
    }
  }).catch(error=>console.warn("[Airtransit] Jamaica DEM unavailable; using relief fallback.",error));

  void queryLayer(BOUNDARY_SERVICE,"*",100).then(features=>{
    const boundaries=extractIslandBoundaries(features);
    if(boundaries.length){
      landPolygons=boundaries;
      terrainRevision++;
      refreshOverview();
      updateChunks(lastUpdateX,lastUpdateZ,true);
      console.info("[Airtransit] Official Jamaica boundary polygons loaded: "+boundaries.length+".");
    }
  }).catch(error=>console.warn("[Airtransit] Official island coastline unavailable; using fallback outline.",error));

  void queryLayer(RIVER_SERVICE,"*",1500).then(features=>{
    if(features.length){
      addRivers(scene,features,getGroundHeight);
      console.info("[Airtransit] WRA river/stream features: "+features.length);
    }else console.warn("[Airtransit] Jamaica river layer returned no features.");
  }).catch(error=>console.warn("[Airtransit] Jamaica river layer unavailable.",error));

  void queryLayer(COMMUNITY_SERVICE,"PARISH,COMM_NAME_,SUM_Popula,SUM_Dwelli",1500).then(features=>{
    if(features.length){
      addCommunityPatches(scene,features,getGroundHeight);
      console.info("[Airtransit] Jamaica community placeholders: "+features.length);
    }else console.warn("[Airtransit] Jamaica community layer returned no features.");
  }).catch(error=>console.warn("[Airtransit] Jamaica community layer unavailable.",error));

  void Promise.all([
    queryLayer(LARGE_QUARRY_SERVICE,"*",500).catch(error=>{
      console.warn("[Airtransit] Large quarry layer unavailable.",error);
      return [] as ArcFeature[];
    }),
    queryLayer(QUARRY_SERVICE,"*",500).catch(error=>{
      console.warn("[Airtransit] General quarry layer unavailable.",error);
      return [] as ArcFeature[];
    })
  ]).then(([large,general])=>{
    addQuarryScars(scene,large,general,getGroundHeight);
    console.info("[Airtransit] Jamaica quarry site records: "+(large.length+general.length));
  });

  return {
    getGroundHeight,
    update:(aircraftX:number,aircraftZ:number)=>updateChunks(aircraftX,aircraftZ)
  };
}
