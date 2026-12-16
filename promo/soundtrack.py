"""Create a small original instrumental bed for the GIKANO introduction."""
import math
import sys
import wave
import numpy as np

out = sys.argv[1]
sr = 44100
duration = int(sys.argv[2]) if len(sys.argv) > 2 else 32
n = sr * duration
audio = np.zeros(n, dtype=np.float32)

def add_tone(start, length, freq, amp, attack=.025, release=.18):
    start_i = int(start*sr)
    count = min(int(length*sr), n-start_i)
    if count <= 0: return
    tt = np.arange(count, dtype=np.float32)/sr
    envelope = np.minimum(1,tt/attack)*np.minimum(1,(length-tt)/release)
    envelope = np.maximum(0,envelope)
    # Warm, synthetic bell with quiet harmonics.
    wavelet = np.sin(2*np.pi*freq*tt)+.26*np.sin(2*np.pi*2*freq*tt)+.08*np.sin(2*np.pi*3*freq*tt)
    audio[start_i:start_i+count] += amp*envelope*wavelet

def note(semitones):
    return 440*2**((semitones-69)/12)

# Eight four-second phrases: C, Am, F, G, then repeat.
chords = ([(60,64,67),(57,60,64),(53,57,60),(55,59,62)]*((duration+15)//16))[:(duration+3)//4]
for bar, chord in enumerate(chords):
    start=bar*4
    for key in chord:
        add_tone(start,3.9,note(key),.025,.35,.6)
    add_tone(start,3.9,note(chord[0]-12),.033,.1,.5)
    pattern=[0,1,2,1,0,1,2,1]
    for step, degree in enumerate(pattern):
        add_tone(start+step*.5,.43,note(chord[degree]+12),.052,.009,.28)

# Soft pulse, synthesized from a falling sine.
for beat in np.arange(0,duration,.5):
    start_i=int(beat*sr)
    count=min(int(.16*sr),n-start_i)
    tt=np.arange(count,dtype=np.float32)/sr
    kick=.055*np.sin(2*np.pi*(80-35*tt)*tt)*np.exp(-tt*27)
    audio[start_i:start_i+count]+=kick

fade=np.minimum(1,np.arange(n,dtype=np.float32)/(sr*1.1))
fade*=np.minimum(1,(n-np.arange(n,dtype=np.float32))/(sr*1.8))
audio=np.clip(audio*fade,-.8,.8)
pcm=(audio*32767).astype('<i2')
with wave.open(out,'wb') as wav:
    wav.setnchannels(1)
    wav.setsampwidth(2)
    wav.setframerate(sr)
    wav.writeframes(pcm.tobytes())
print(out)
