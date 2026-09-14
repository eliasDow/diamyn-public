#!/usr/bin/env python3
"""
Admin script for managing early access codes.
Provides command-line utilities for creating, listing, and managing access codes.
"""

import argparse
import json
import os
import sys
from datetime import datetime
from typing import Dict, List, Optional

# Add the current directory to Python path to import our services
sys.path.append(os.path.dirname(os.path.abspath(__file__)))

from services.access_code_service import access_code_service


class AccessCodeAdmin:
    """Admin interface for managing early access codes."""

    def __init__(self):
        self.service = access_code_service

    def create_codes(
        self,
        count: int,
        max_uses: int = 1,
        expires_in_days: int = 30,
        metadata: Optional[Dict] = None,
    ) -> List[Dict]:
        """Create multiple access codes."""
        print(f"Creating {count} access codes...")

        created_codes = []
        for i in range(count):
            try:
                code_doc = self.service.create_access_code(
                    max_uses=max_uses,
                    expires_in_days=expires_in_days,
                    metadata=metadata or {},
                )
                created_codes.append(code_doc)

                # Progress indicator
                if (i + 1) % 10 == 0 or i == count - 1:
                    print(f"Created {i + 1}/{count} codes...")

            except Exception as e:
                print(f"Error creating code {i + 1}: {str(e)}")

        return created_codes

    def list_codes(self, limit: int = 50, status: Optional[str] = None) -> List[Dict]:
        """List access codes."""
        try:
            codes = self.service.list_access_codes(limit=limit, status=status)
            return codes
        except Exception as e:
            print(f"Error listing codes: {str(e)}")
            return []

    def get_stats(self) -> Dict:
        """Get access code statistics."""
        try:
            return self.service.get_access_code_stats()
        except Exception as e:
            print(f"Error getting stats: {str(e)}")
            return {}

    def export_codes(self, codes: List[Dict], filename: str = None) -> str:
        """Export codes to a JSON file."""
        if not filename:
            timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
            filename = f"access_codes_{timestamp}.json"

        # Prepare data for export (convert datetime objects to strings)
        export_data = []
        for code in codes:
            export_code = code.copy()
            if "createdAt" in export_code and isinstance(
                export_code["createdAt"], datetime
            ):
                export_code["createdAt"] = export_code["createdAt"].isoformat()
            if "expiresAt" in export_code and isinstance(
                export_code["expiresAt"], datetime
            ):
                export_code["expiresAt"] = export_code["expiresAt"].isoformat()
            export_data.append(export_code)

        try:
            with open(filename, "w") as f:
                json.dump(export_data, f, indent=2)
            print(f"Exported {len(codes)} codes to {filename}")
            return filename
        except Exception as e:
            print(f"Error exporting codes: {str(e)}")
            return ""

    def print_codes_table(self, codes: List[Dict]):
        """Print codes in a formatted table."""
        if not codes:
            print("No codes found.")
            return

        # Table headers
        print(
            f"{'Code':<12} {'Status':<8} {'Uses':<10} {'Expires':<12} {'Created':<12}"
        )
        print("-" * 70)

        for code in codes:
            code_str = code.get("code", "N/A")
            status = code.get("status", "N/A")
            uses = f"{code.get('usedCount', 0)}/{code.get('maxUses', 0)}"

            # Format dates
            expires_at = code.get("expiresAt")
            if isinstance(expires_at, datetime):
                expires_str = expires_at.strftime("%Y-%m-%d")
            elif isinstance(expires_at, str):
                try:
                    dt = datetime.fromisoformat(expires_at.replace("Z", "+00:00"))
                    expires_str = dt.strftime("%Y-%m-%d")
                except:
                    expires_str = (
                        expires_at[:10] if len(expires_at) > 10 else expires_at
                    )
            else:
                expires_str = "N/A"

            created_at = code.get("createdAt")
            if isinstance(created_at, datetime):
                created_str = created_at.strftime("%Y-%m-%d")
            elif isinstance(created_at, str):
                try:
                    dt = datetime.fromisoformat(created_at.replace("Z", "+00:00"))
                    created_str = dt.strftime("%Y-%m-%d")
                except:
                    created_str = (
                        created_at[:10] if len(created_at) > 10 else created_at
                    )
            else:
                created_str = "N/A"

            print(
                f"{code_str:<12} {status:<8} {uses:<10} {expires_str:<12} {created_str:<12}"
            )

    def print_stats(self, stats: Dict):
        """Print statistics in a formatted way."""
        if not stats:
            print("No statistics available.")
            return

        print("\n=== Access Code Statistics ===")
        print(f"Total Codes:        {stats.get('totalCodes', 0)}")
        print(f"Active Codes:       {stats.get('activeCodes', 0)}")
        print(f"Used Codes:         {stats.get('usedCodes', 0)}")
        print(f"Expired Codes:      {stats.get('expiredCodes', 0)}")
        print(f"Total Redemptions:  {stats.get('totalRedemptions', 0)}")
        print(f"Users with Access:  {stats.get('usersWithAccess', 0)}")


def main():
    """Main CLI interface."""
    parser = argparse.ArgumentParser(
        description="Early Access Code Administration Tool"
    )
    subparsers = parser.add_subparsers(dest="command", help="Available commands")

    # Create command
    create_parser = subparsers.add_parser("create", help="Create access codes")
    create_parser.add_argument("count", type=int, help="Number of codes to create")
    create_parser.add_argument(
        "--max-uses", type=int, default=1, help="Maximum uses per code (default: 1)"
    )
    create_parser.add_argument(
        "--expires-in-days",
        type=int,
        default=30,
        help="Days until expiration (default: 30)",
    )
    create_parser.add_argument(
        "--campaign", type=str, help="Campaign or batch identifier"
    )
    create_parser.add_argument(
        "--notes", type=str, help="Additional notes for metadata"
    )
    create_parser.add_argument("--export", type=str, help="Export codes to JSON file")

    # List command
    list_parser = subparsers.add_parser("list", help="List access codes")
    list_parser.add_argument(
        "--limit", type=int, default=50, help="Maximum codes to list (default: 50)"
    )
    list_parser.add_argument(
        "--status", choices=["active", "used", "expired"], help="Filter by status"
    )
    list_parser.add_argument("--export", type=str, help="Export codes to JSON file")

    # Stats command
    subparsers.add_parser("stats", help="Show access code statistics")

    # Batch commands
    batch_parser = subparsers.add_parser("batch", help="Batch operations")
    batch_parser.add_argument(
        "action",
        choices=["beta-testers", "partners", "demo"],
        help="Predefined batch operations",
    )

    args = parser.parse_args()

    if not args.command:
        parser.print_help()
        return

    admin = AccessCodeAdmin()

    if args.command == "create":
        # Prepare metadata
        metadata = {}
        if args.campaign:
            metadata["campaign"] = args.campaign
        if args.notes:
            metadata["notes"] = args.notes
        if not metadata:
            metadata = {"created_via": "admin_script"}

        # Create codes
        codes = admin.create_codes(
            count=args.count,
            max_uses=args.max_uses,
            expires_in_days=args.expires_in_days,
            metadata=metadata,
        )

        print(f"\nSuccessfully created {len(codes)} access codes:")
        admin.print_codes_table(codes)

        # Export if requested
        if args.export:
            admin.export_codes(codes, args.export)

    elif args.command == "list":
        codes = admin.list_codes(limit=args.limit, status=args.status)

        status_filter = f" (status: {args.status})" if args.status else ""
        print(f"\nAccess Codes{status_filter}:")
        admin.print_codes_table(codes)

        # Export if requested
        if args.export:
            admin.export_codes(codes, args.export)

    elif args.command == "stats":
        stats = admin.get_stats()
        admin.print_stats(stats)

    elif args.command == "batch":
        if args.action == "beta-testers":
            print("Creating codes for beta testers...")
            codes = admin.create_codes(
                count=50,
                max_uses=1,
                expires_in_days=90,
                metadata={"campaign": "beta_testers", "created_via": "admin_script"},
            )
            admin.export_codes(codes, "beta_testers_codes.json")

        elif args.action == "partners":
            print("Creating codes for partners...")
            codes = admin.create_codes(
                count=20,
                max_uses=5,
                expires_in_days=180,
                metadata={"campaign": "partners", "created_via": "admin_script"},
            )
            admin.export_codes(codes, "partner_codes.json")

        elif args.action == "demo":
            print("Creating demo codes...")
            codes = admin.create_codes(
                count=10,
                max_uses=1,
                expires_in_days=7,
                metadata={"campaign": "demo", "created_via": "admin_script"},
            )
            admin.export_codes(codes, "demo_codes.json")


if __name__ == "__main__":
    try:
        main()
    except KeyboardInterrupt:
        print("\nOperation cancelled.")
        sys.exit(1)
    except Exception as e:
        print(f"Error: {str(e)}")
        sys.exit(1)
