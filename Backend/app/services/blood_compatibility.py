from typing import List

COMPATIBLE_DONORS_FOR_RECEIVER = {
    "O-": ["O-"],
    "O+": ["O-", "O+"],
    "A-": ["O-", "A-"],
    "A+": ["O-", "O+", "A-", "A+"],
    "B-": ["O-", "B-"],
    "B+": ["O-", "O+", "B-", "B+"],
    "AB-": ["O-", "A-", "B-", "AB-"],
    "AB+": ["O-", "O+", "A-", "A+", "B-", "B+", "AB-", "AB+"],
}


class BloodCompatibilityService:
    @staticmethod
    def get_compatible_donor_groups(receiver_blood_group: str) -> List[str]:
        bg = receiver_blood_group.strip().upper()
        return COMPATIBLE_DONORS_FOR_RECEIVER.get(bg, [bg])
