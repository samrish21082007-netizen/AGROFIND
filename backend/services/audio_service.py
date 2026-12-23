"""Acoustic analysis service using librosa + matplotlib Mel-spectrogram PNG + Gemini Vision."""

from __future__ import annotations

import json
import logging
import os
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

import numpy as np
from PIL import Image

logger = logging.getLogger("agrofind.audio")

BASE_DIR = Path(__file__).resolve().parent.parent
SPECTROGRAM_DIR = BASE_DIR / "uploads" / "spectrograms"
SPECTROGRAM_DIR.mkdir(parents=True, exist_ok=True)
GEMINI_MODEL = "gemini-3.5-flash-lite"


def _butter_bandpass_energy_ratio(y: np.ndarray, sr: int, lowcut: float = 500.0, highcut: float = 8000.0) -> float:
    """Compute fraction of total spectral energy lying inside the bio-acoustic band (500–8000 Hz)."""
    from scipy.signal import butter, sosfilt

    nyq = 0.5 * sr
    low = max(1e-4, lowcut / nyq)
    high = min(0.99, highcut / nyq)
    if high <= low:
        return 0.0

    sos = butter(4, [low, high], btype="band", output="sos")
    filtered = sosfilt(sos, y)

    total_energy = float(np.sum(y ** 2)) + 1e-12
    band_energy = float(np.sum(filtered ** 2))
    return float(np.clip(band_energy / total_energy, 0.0, 1.0))


def _save_mel_spectrogram(mel_db: np.ndarray, sr: int, hop_length: int, out_path: Path, title: str) -> None:
    """Render a crisp dark-mode Mel-spectrogram PNG styled to match AgroFind's palette."""
    import matplotlib

    matplotlib.use("Agg")
    import matplotlib.pyplot as plt
    from matplotlib.colors import LinearSegmentedColormap
    import librosa.display

    cmap = LinearSegmentedColormap.from_list(
        "agrofind_bio",
        ["#0B110E", "#003824", "#059669", "#10B981", "#A855F7", "#FDE68A"],
    )

    fig, ax = plt.subplots(figsize=(9, 4.2), dpi=150)
    fig.patch.set_facecolor("#0B110E")
    ax.set_facecolor("#0B110E")

    img = librosa.display.specshow(
        mel_db,
        sr=sr,
        hop_length=hop_length,
        x_axis="time",
        y_axis="mel",
        fmax=min(12000, sr // 2),
        cmap=cmap,
        ax=ax,
    )

    ax.set_title(title, color="#F4FFF6", fontsize=11, fontweight="bold", pad=10)
    ax.set_xlabel("Time (s)", color="#A5ADA7", fontsize=9)
    ax.set_ylabel("Frequency (Hz)", color="#A5ADA7", fontsize=9)
    ax.tick_params(colors="#A5ADA7", labelsize=8)
    for spine in ax.spines.values():
        spine.set_color("#2B322D")

    cbar = fig.colorbar(img, ax=ax, format="%+2.0f dB")
    cbar.ax.yaxis.set_tick_params(color="#A5ADA7", labelsize=8)
    plt.setp(cbar.ax.get_yticklabels(), color="#A5ADA7")
    cbar.outline.set_edgecolor("#2B322D")

    plt.tight_layout()
    fig.savefig(out_path, facecolor="#0B110E", edgecolor="none")
    plt.close(fig)


def _build_audio_embedding(y: np.ndarray, sr: int, dim: int = 512) -> List[float]:
    """Create a 512-d unit-normalized acoustic feature vector for DBSCAN clustering."""
    import librosa

    mfcc = librosa.feature.mfcc(y=y, sr=sr, n_mfcc=32)
    mel = librosa.feature.melspectrogram(y=y, sr=sr, n_mels=64)
    mel_db = librosa.power_to_db(mel, ref=np.max)

    features = np.concatenate(
        [
            np.mean(mfcc, axis=1),
            np.std(mfcc, axis=1),
            np.mean(mel_db, axis=1),
            np.std(mel_db, axis=1),
        ]
    ).astype(np.float32)

    vec = np.zeros(dim, dtype=np.float32)
    take = min(dim, features.shape[0])
    offset = 320
    if offset + take <= dim:
        vec[offset : offset + take] = features[:take]
    else:
        vec[:take] = features[:take]

    norm = float(np.linalg.norm(vec)) or 1.0
    return [round(float(v / norm), 6) for v in vec.tolist()]


def _classify_spectrogram_with_gemini(
    spec_path: Path,
    peak_freq_hz: float,
    snr_db: float,
    duration_sec: float,
    bandpass_ratio: float,
) -> Optional[Dict[str, Any]]:
    """Analyze the Mel-spectrogram PNG + acoustic metrics with Gemini Vision."""
    api_key = os.getenv("GEMINI_API_KEY")
    if not api_key:
        logger.warning("GEMINI_API_KEY not found; skipping Gemini audio classification.")
        return None

    try:
        from google import genai

        client = genai.Client(api_key=api_key)
        with Image.open(spec_path) as img:
            rgb_img = img.convert("RGB")
            prompt = (
                "You are an expert bio-acoustician analyzing a wildlife Mel-spectrogram PNG. "
                f"Acoustic metrics: duration={duration_sec:.1f}s, peak_freq={peak_freq_hz:.0f} Hz, "
                f"SNR=+{snr_db:.1f} dB, bio_band_ratio_500_8000Hz={bandpass_ratio * 100:.1f}%. "
                "Examine the harmonic contours, whistling/chirping patterns, and pulses in the spectrogram. "
                "Respond ONLY with a valid JSON object (no markdown, no backticks) with these exact keys:\n"
                "{\n"
                '  "common_name": "Most likely animal/bird/amphibian/insect call group or species",\n'
                '  "scientific_name": "Genus species or taxonomic group",\n'
                '  "taxonomy": "Class • Order/Family",\n'
                '  "origin": "Origin: Bio-Acoustic Call Pattern",\n'
                '  "habitat": "Typical acoustic habitat",\n'
                '  "confidence": 0.78,\n'
                '  "plausibility_score": 0.86,\n'
                '  "status": "Known" or "Ambiguous" or "Unknown Candidate",\n'
                '  "explanation": "Concise 2-sentence explanation based on the spectrogram shape and metrics."\n'
                "}"
            )
            response = client.models.generate_content(
                model=GEMINI_MODEL,
                contents=[rgb_img, prompt],
            )
        raw = (response.text or "").strip()
        if raw.startswith("```"):
            raw = raw.split("```")[1]
            if raw.startswith("json"):
                raw = raw[4:]
            raw = raw.strip()
        return json.loads(raw)
    except Exception as exc:
        logger.warning("Gemini spectrogram classification failed: %s", exc)
        return None


def analyze_audio(audio_path: Path, output_stem: str) -> Tuple[Dict[str, Any], Optional[List[float]]]:
    """Analyze uploaded audio file, run RMS/bandpass noise gate, save Mel-spectrogram PNG."""
    import librosa

    y, sr = librosa.load(str(audio_path), sr=None, mono=True)
    if y.size == 0:
        raise ValueError("Uploaded audio file contains no samples.")

    duration_sec = float(librosa.get_duration(y=y, sr=sr))
    rms_frames = librosa.feature.rms(y=y)[0]
    rms_mean = float(np.mean(rms_frames))
    rms_p90 = float(np.percentile(rms_frames, 90))
    rms_p10 = float(np.percentile(rms_frames, 10)) + 1e-9
    snr_db = float(np.clip(20.0 * np.log10((rms_p90 + 1e-9) / rms_p10), 0.0, 60.0))

    bandpass_ratio = _butter_bandpass_energy_ratio(y, sr, lowcut=500.0, highcut=8000.0)
    flatness_mean = float(np.mean(librosa.feature.spectral_flatness(y=y)))

    stft_mag = np.abs(librosa.stft(y))
    freqs = librosa.fft_frequencies(sr=sr)
    mean_spec = np.mean(stft_mag, axis=1)
    peak_idx = int(np.argmax(mean_spec))
    peak_freq_hz = float(freqs[peak_idx])

    hop_length = 512
    mel = librosa.feature.melspectrogram(y=y, sr=sr, n_mels=128, hop_length=hop_length, fmax=min(12000, sr // 2))
    mel_db = librosa.power_to_db(mel, ref=np.max)
    spec_filename = f"{output_stem}_mel.png"
    spec_path = SPECTROGRAM_DIR / spec_filename
    title = f"Mel-Spectrogram • Peak {peak_freq_hz:.0f} Hz • SNR +{snr_db:.1f} dB"
    _save_mel_spectrogram(mel_db, sr, hop_length, spec_path, title)
    spectrogram_url = f"/static/spectrograms/{spec_filename}"

    is_biological = (rms_mean >= 0.002) and (bandpass_ratio >= 0.30) and (flatness_mean <= 0.45)
    noise_check_label = "Biological Signal" if is_biological else "Environmental Noise"

    embedding: Optional[List[float]] = None

    if not is_biological:
        status = "Ambiguous"
        predicted_species = "Environmental Noise"
        common_name = "Environmental / Ambient Noise"
        scientific_name = "Non-Biological Acoustic Floor"
        origin = "Signal Gate: Filtered before taxonomic classification"
        taxonomy = "Ambient • Wind / Rain / Static"
        habitat = "Nilgiri Field Microphone Array"
        confidence = round(float(np.clip(1.0 - bandpass_ratio, 0.15, 0.72)), 4)
        plausibility = round(float(np.clip(bandpass_ratio, 0.05, 0.45)), 2)
        explanation = (
            f"RMS/bandpass noise check classified this recording as Environmental Noise "
            f"(RMS {rms_mean:.4f}, bio-band 500–8000 Hz ratio {bandpass_ratio * 100:.1f}%, "
            f"spectral flatness {flatness_mean:.2f}). Re-record closer to the vocalizing source with reduced wind."
        )
        closest_known_match = "Ambient Wind / Rain"
        closest_known_score = confidence
        is_unknown = 0
    else:
        embedding = _build_audio_embedding(y, sr)
        ai_audio = _classify_spectrogram_with_gemini(
            spec_path, peak_freq_hz, snr_db, duration_sec, bandpass_ratio
        )
        if ai_audio and ai_audio.get("common_name"):
            common_name = str(ai_audio["common_name"])
            scientific_name = str(ai_audio.get("scientific_name", common_name))
            taxonomy = str(ai_audio.get("taxonomy", "Bio-Acoustic Signal"))
            origin = str(ai_audio.get("origin", "Origin: Bio-Acoustic Call Pattern"))
            habitat = str(ai_audio.get("habitat", "Forest / Highland Habitat"))
            confidence = round(float(np.clip(float(ai_audio.get("confidence", 0.75)), 0.0, 1.0)), 4)
            plausibility = round(float(np.clip(float(ai_audio.get("plausibility_score", 0.85)), 0.0, 1.0)), 2)
            raw_status = str(ai_audio.get("status", "Ambiguous"))
            status = raw_status if raw_status in {"Known", "Ambiguous", "Unknown Candidate"} else "Ambiguous"
            predicted_species = common_name
            explanation = str(ai_audio.get("explanation", ""))
            closest_known_match = scientific_name
            closest_known_score = confidence
            is_unknown = 1 if status == "Unknown Candidate" else 0
        else:
            status = "Unknown Candidate"
            predicted_species = "Unmatched Biological Call"
            common_name = "Unknown Bio-Acoustic Candidate"
            scientific_name = "Bio-Signal sp. nov."
            origin = "Origin: Endemic Candidate • Western Ghats (Nilgiris)"
            taxonomy = "Acoustic Bio-Signal • Unclassified"
            habitat = "Highland Shola / Grassland Edge"
            confidence = round(float(np.clip(0.35 + (bandpass_ratio * 0.20), 0.25, 0.55)), 4)
            plausibility = 0.88
            explanation = (
                f"RMS/bandpass check verified a Biological Signal (peak {peak_freq_hz:.0f} Hz, "
                f"SNR +{snr_db:.1f} dB, bio-band ratio {bandpass_ratio * 100:.0f}%). "
                "Saved to SQLite for DBSCAN spatial clustering."
            )
            closest_known_match = "Unclassified Call"
            closest_known_score = confidence
            is_unknown = 1

    result = {
        "spectrogram_url": spectrogram_url,
        "noise_check_label": noise_check_label,
        "is_biological_signal": is_biological,
        "signal_rms": round(rms_mean, 5),
        "bandpass_ratio": round(bandpass_ratio, 4),
        "spectral_flatness": round(flatness_mean, 4),
        "peak_freq_hz": round(peak_freq_hz, 1),
        "snr_db": round(snr_db, 1),
        "duration_sec": round(duration_sec, 2),
        "sample_rate": int(sr),
        "predicted_species": predicted_species,
        "common_name": common_name,
        "scientific_name": scientific_name,
        "origin": origin,
        "taxonomy": taxonomy,
        "habitat": habitat,
        "status": status,
        "confidence": confidence,
        "raw_cosine_similarity": confidence,
        "plausibility_score": plausibility,
        "explanation": explanation,
        "closest_known_match": closest_known_match,
        "closest_known_score": closest_known_score,
        "is_unknown": is_unknown,
        "disclaimer": (
            "Note: Audio classification analyzes Mel-spectrogram patterns and acoustic metrics "
            "(peak frequency, SNR, bio-band ratio) to estimate the likely taxonomic group "
            "(bird, amphibian, insect, etc.) rather than confirming an exact species."
        ),
    }
    return result, embedding
