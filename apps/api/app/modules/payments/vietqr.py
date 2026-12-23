from decimal import Decimal
import re


def crc16_ccitt_false(data: bytes) -> str:
    """Compute CRC-16/CCITT-FALSE (poly 0x1021, init 0xFFFF) as 4-char uppercase hex."""
    crc = 0xFFFF
    for byte in data:
        crc ^= byte << 8
        for _ in range(8):
            if crc & 0x8000:
                crc = ((crc << 1) ^ 0x1021) & 0xFFFF
            else:
                crc = (crc << 1) & 0xFFFF
    return f"{crc:04X}"


def _tlv(tag: str, value: str) -> str:
    return f"{tag}{len(value):02d}{value}"


def _sanitize_ascii(text: str, max_len: int = 50) -> str:
    cleaned = re.sub(r"[^A-Za-z0-9 \-]", "", text).strip()
    return cleaned[:max_len]


def build_vietqr_payload(
    bank_bin: str,
    account_no: str,
    amount: Decimal | int | float,
    description: str,
) -> str:
    """Build an EMVCo / NAPAS 247 VietQR dynamic transfer payload."""
    bank_info = _tlv("00", bank_bin.strip()) + _tlv("01", account_no.strip())
    consumer_account = (
        _tlv("00", "A000000727")
        + _tlv("01", bank_info)
        + _tlv("02", "QRIBFTTA")
    )

    parts = [
        _tlv("00", "01"),
        _tlv("01", "12"),
        _tlv("38", consumer_account),
        _tlv("53", "704"),
    ]

    int_amount = int(round(float(amount)))
    if int_amount > 0:
        parts.append(_tlv("54", str(int_amount)))

    parts.append(_tlv("58", "VN"))

    safe_desc = _sanitize_ascii(description, 50)
    if safe_desc:
        parts.append(_tlv("62", _tlv("08", safe_desc)))

    payload_without_crc = "".join(parts) + "6304"
    crc = crc16_ccitt_false(payload_without_crc.encode("ascii"))
    return payload_without_crc + crc
