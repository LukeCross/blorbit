#!/bin/zsh
# Dev helper: stitches the vertical advert from /tmp/ad/{a,pack,book,skins,b}/*.png (scripts/advert-capture.mjs) and /tmp/ad/ov-*.png
# (scripts/advert-overlays.mjs) into /tmp/ad/blorbit-advert.mp4 (1080x1920, 30fps, 20s) with the soundtrack from scripts/advert-audio.mjs (/tmp/ad/advert.wav).
set -e
cd /tmp/ad
F=30
if [[ "${1:-}" == --linkedin ]]; then
  # Start on the roll, then follow the four creatures through the planet's restoration.
  ffmpeg -loglevel error -y -framerate $F -i linkedin/%04d.png \
    -i ov-brand.png -i ov-roll.png -i ov-wake.png -i ov-looks.png -i ov-cards.png -i ov-finish.png \
    -framerate $F -i planet/%04d.png -i ov-biomes.png -i ov-cleared.png \
    -i ov-friends1.png -i ov-friends2.png -i ov-friends3.png -i ov-friends4.png -i linkedin.wav \
    -filter_complex "
    [0]trim=end_frame=240[intro];
    [intro][7]concat=n=2:v=1:a=0,fps=30[film];
    [film][1]overlay=format=rgb:enable='lt(t,8)'[brand];
    [brand][2]overlay=format=rgb:enable='lt(t,2)'[roll];
    [roll][3]overlay=format=rgb:enable='gte(t,2)*lt(t,4)':y='64*exp(-12*abs(t-2))*cos(18*(t-2))'[wake];
    [wake][4]overlay=format=rgb:enable='gte(t,4)*lt(t,6)':y='64*exp(-12*abs(t-4))*cos(18*(t-4))'[looks];
    [looks][5]overlay=format=rgb:enable='gte(t,6)*lt(t,8)':y='64*exp(-12*abs(t-6))*cos(18*(t-6))'[cards];
    [cards][8]overlay=format=rgb:enable='gte(t,8)*lt(t,13.5)':y='64*exp(-12*abs(t-8))*cos(18*(t-8))'[biomes];
    [biomes][9]overlay=format=rgb:enable='gte(t,13.5)*lt(t,15)':y='64*exp(-12*abs(t-13.5))*cos(18*(t-13.5))'[cleared];
    [cleared][10]overlay=format=rgb:enable='gte(t,8)*lt(t,9.5)'[one];
    [one][11]overlay=format=rgb:enable='gte(t,9.5)*lt(t,11)'[two];
    [two][12]overlay=format=rgb:enable='gte(t,11)*lt(t,12.5)'[three];
    [three][13]overlay=format=rgb:enable='gte(t,12.5)*lt(t,15)'[four];
    [four][6]overlay=format=rgb:enable='gte(t,15)',scale=out_color_matrix=bt709,format=yuv420p[out]
    " -map '[out]' -map 14:a -t 17 -c:v libx264 -preset slow -crf 16 -g 60 \
    -color_primaries bt709 -color_trc bt709 -colorspace bt709 -c:a aac -b:a 192k -movflags +faststart blorbit-linkedin-17s.mp4
  ffmpeg -loglevel error -y -i linkedin/0124.png -i ov-cover.png -filter_complex 'overlay=format=rgb' -frames:v 1 blorbit-linkedin-cover.png
  echo 'wrote /tmp/ad/blorbit-linkedin-17s.mp4 and /tmp/ad/blorbit-linkedin-cover.png'
  exit 0
fi

# clip lengths in frames (trimmed from the captures), a bit of crossfade between them
ffmpeg -loglevel error -y \
  -framerate $F -i a/%04d.png -framerate $F -i pack/%04d.png -framerate $F -i book/%04d.png -framerate $F -i skins/%04d.png -framerate $F -i b/%04d.png \
  -loop 1 -framerate $F -i ov-end.png \
  -loop 1 -framerate $F -i ov-c1.png -loop 1 -framerate $F -i ov-c2.png -loop 1 -framerate $F -i ov-c3.png \
  -loop 1 -framerate $F -i ov-c4.png -loop 1 -framerate $F -i ov-c6.png -loop 1 -framerate $F -i ov-c5.png -loop 1 -framerate $F -i ov-mark.png -i advert.wav \
  -filter_complex "
  [0]trim=end=4.4,setpts=PTS-STARTPTS,fps=30,scale=1080:1920,format=yuv420p[a];
  [1]trim=end=4.6,setpts=PTS-STARTPTS,fps=30,scale=1080:1920,format=yuv420p[p];
  [2]trim=end=2.8,setpts=PTS-STARTPTS,fps=30,scale=1080:1920,format=yuv420p[k];
  [3]trim=end=5.0,setpts=PTS-STARTPTS,fps=30,scale=1080:1920,format=yuv420p[s];
  [4]trim=end=2.0,setpts=PTS-STARTPTS,fps=30,scale=1080:1920,format=yuv420p[b];
  [5]trim=end=3.0,setpts=PTS-STARTPTS,fps=30,format=yuv420p,fade=t=in:st=0:d=0.4[e];
  [a][p]xfade=transition=slideleft:duration=0.35:offset=4.05[ap];
  [ap][k]xfade=transition=slideleft:duration=0.35:offset=8.3[apk];
  [apk][s]xfade=transition=slideleft:duration=0.35:offset=10.75[apks];
  [apks][b]xfade=transition=slideleft:duration=0.35:offset=15.4[apksb];
  [apksb][e]xfade=transition=fade:duration=0.4:offset=17.0[v];
  [6]format=rgba,fade=t=in:st=0.2:d=0.3:alpha=1,fade=t=out:st=1.9:d=0.25:alpha=1[o1];
  [7]format=rgba,fade=t=in:st=2.2:d=0.3:alpha=1,fade=t=out:st=3.9:d=0.25:alpha=1[o2];
  [8]format=rgba,fade=t=in:st=4.5:d=0.3:alpha=1,fade=t=out:st=8.1:d=0.25:alpha=1[o3];
  [9]format=rgba,fade=t=in:st=8.55:d=0.3:alpha=1,fade=t=out:st=10.65:d=0.25:alpha=1[o4];
  [10]format=rgba,fade=t=in:st=11.1:d=0.3:alpha=1,fade=t=out:st=15.1:d=0.25:alpha=1[o6];
  [11]format=rgba,fade=t=in:st=15.6:d=0.25:alpha=1,fade=t=out:st=16.8:d=0.2:alpha=1[o5];
  [12]format=rgba,fade=t=in:st=0.1:d=0.3:alpha=1,fade=t=out:st=8.0:d=0.3:alpha=1[mk];
  [v][o1]overlay=shortest=0:eof_action=pass[v1];[v1][o2]overlay=eof_action=pass[v2];[v2][o3]overlay=eof_action=pass[v3];
  [v3][o4]overlay=eof_action=pass[v4];[v4][o6]overlay=eof_action=pass[v6];[v6][o5]overlay=eof_action=pass[v5];[v5][mk]overlay=eof_action=pass,trim=end=20,format=yuv420p[out]
  " -map "[out]" -map 13:a -r $F -c:v libx264 -crf 17 -preset slow -c:a aac -b:a 192k -shortest -movflags +faststart blorbit-advert.mp4
echo wrote /tmp/ad/blorbit-advert.mp4
