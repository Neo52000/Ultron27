"""Mesure la vitesse réelle de transcription sur ton PC (facteur temps réel).

Usage : python bench.py --model-dir C:\\ultron\\models\\whisper-small fichier16k.wav
Un facteur inférieur à 1 signifie plus rapide que la parole. Aucun réseau, aucun téléchargement.
"""
import argparse
import time

import server


def main():
    p = argparse.ArgumentParser()
    p.add_argument("--model-dir", required=True)
    p.add_argument("--threads", type=int, default=4)
    p.add_argument("wav")
    a = p.parse_args()
    pcm = server.parse_wav(open(a.wav, "rb").read())
    seconds = len(pcm) / 2 / server.SAMPLE_RATE
    t0 = time.perf_counter()
    t = server.WhisperTranscriber(a.model_dir, threads=a.threads)
    load = time.perf_counter() - t0
    t0 = time.perf_counter()
    text, lang = t.transcribe(pcm)
    run = time.perf_counter() - t0
    print(f"Chargement du modèle : {load:.1f} s")
    print(f"Audio : {seconds:.1f} s, transcription : {run:.1f} s, facteur temps réel : {run / seconds:.2f}")
    print(f"Langue : {lang}")
    print(f"Texte : {text}")


if __name__ == "__main__":
    main()
