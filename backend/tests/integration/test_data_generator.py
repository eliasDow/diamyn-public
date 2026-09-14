"""
Test data generation utilities for integration tests.

Provides realistic test data for various scenarios including:
- Financial data samples
- Document structures
- Tag configurations
- User scenarios
"""

import datetime
import random
import uuid
from typing import Any, Dict, List


class FinancialDataGenerator:
    """Generate realistic financial test data."""

    @staticmethod
    def generate_quarterly_revenue(
        quarters: int = 4, base_revenue: int = 1000000
    ) -> List[Dict[str, Any]]:
        """Generate quarterly revenue data with realistic growth patterns."""
        revenue_data = []
        current_revenue = base_revenue

        for q in range(1, quarters + 1):
            # Add some realistic variation
            growth_rate = random.uniform(-0.05, 0.15)  # -5% to +15% quarterly growth
            current_revenue = int(current_revenue * (1 + growth_rate))

            quarter_data = {
                "quarter": f"Q{q}",
                "revenue": current_revenue,
                "formatted_revenue": f"${current_revenue:,.0f}",
                "growth_rate": f"{growth_rate * 100:.1f}%",
                "date": f"2024-{q * 3:02d}-01",
            }
            revenue_data.append(quarter_data)

        return revenue_data

    @staticmethod
    def generate_expense_breakdown() -> List[Dict[str, Any]]:
        """Generate realistic expense breakdown."""
        categories = [
            ("Personnel", 0.45),
            ("Technology", 0.20),
            ("Marketing", 0.15),
            ("Operations", 0.10),
            ("Legal & Compliance", 0.05),
            ("Other", 0.05),
        ]

        total_expenses = random.randint(700000, 900000)
        expense_data = []

        for category, percentage in categories:
            amount = int(total_expenses * percentage)
            expense_data.append(
                {
                    "category": category,
                    "amount": amount,
                    "formatted_amount": f"${amount:,.0f}",
                    "percentage": f"{percentage * 100:.1f}%",
                }
            )

        return expense_data

    @staticmethod
    def generate_kpi_metrics() -> List[Dict[str, Any]]:
        """Generate realistic KPI metrics."""
        return [
            {
                "id": "customer_acquisition_cost",
                "name": "Customer Acquisition Cost",
                "value": random.randint(150, 300),
                "unit": "USD",
                "trend": "decreasing",
                "target": 200,
            },
            {
                "id": "monthly_recurring_revenue",
                "name": "Monthly Recurring Revenue",
                "value": random.randint(80000, 120000),
                "unit": "USD",
                "trend": "increasing",
                "target": 100000,
            },
            {
                "id": "churn_rate",
                "name": "Customer Churn Rate",
                "value": round(random.uniform(2.0, 8.0), 2),
                "unit": "percentage",
                "trend": "stable",
                "target": 5.0,
            },
            {
                "id": "net_promoter_score",
                "name": "Net Promoter Score",
                "value": random.randint(30, 70),
                "unit": "score",
                "trend": "increasing",
                "target": 50,
            },
        ]


class DocumentDataGenerator:
    """Generate realistic document and presentation data."""

    @staticmethod
    def generate_slide_content(num_slides: int = 5) -> List[Dict[str, Any]]:
        """Generate realistic slide content for presentations."""
        slide_templates = [
            {
                "title": "Executive Summary",
                "content_template": "Q{quarter} performance shows {trend} results with revenue of {revenue} and {growth_description}.",
                "slide_type": "summary",
            },
            {
                "title": "Revenue Analysis",
                "content_template": "Revenue grew by {growth_rate} to reach {revenue}, driven by {key_driver}.",
                "slide_type": "analysis",
            },
            {
                "title": "Market Expansion",
                "content_template": "Expanded into {num_markets} new markets with {success_metric}.",
                "slide_type": "strategy",
            },
            {
                "title": "Operational Metrics",
                "content_template": "Key metrics include {metric_1} and {metric_2}, showing {performance_trend}.",
                "slide_type": "metrics",
            },
            {
                "title": "Future Outlook",
                "content_template": "Looking ahead to {next_quarter}, we expect {projection} based on {reasoning}.",
                "slide_type": "projection",
            },
        ]

        slides = []
        for i in range(num_slides):
            template = slide_templates[i % len(slide_templates)]

            # Fill in template variables with realistic data
            content = template["content_template"].format(
                quarter="Q4",
                trend=random.choice(["strong", "steady", "improving"]),
                revenue=f"${random.randint(1000000, 2000000):,.0f}",
                growth_description=f"{random.randint(10, 25)}% growth",
                growth_rate=f"{random.randint(15, 30)}%",
                key_driver=random.choice(
                    [
                        "new product launches",
                        "market expansion",
                        "operational efficiency",
                    ]
                ),
                num_markets=random.randint(2, 5),
                success_metric=f"{random.randint(20, 40)}% increase in market share",
                metric_1=f"CAC of ${random.randint(150, 250)}",
                metric_2=f"LTV of ${random.randint(1500, 2500)}",
                performance_trend=random.choice(
                    ["positive momentum", "steady improvement", "strong performance"]
                ),
                next_quarter="Q1 2025",
                projection=f"{random.randint(10, 20)}% revenue growth",
                reasoning=random.choice(
                    ["market trends", "product pipeline", "customer feedback"]
                ),
            )

            slides.append(
                {
                    "slide_number": i + 1,
                    "title": template["title"],
                    "content": content,
                    "slide_type": template["slide_type"],
                    "estimated_tokens": len(content.split())
                    * 1.3,  # Rough token estimate
                }
            )

        return slides

    @staticmethod
    def generate_table_data(rows: int = 10, cols: int = 5) -> List[List[str]]:
        """Generate realistic table data for autocomplete testing."""
        headers = ["Metric", "Q1 2024", "Q2 2024", "Q3 2024", "Q4 2024"][:cols]

        metrics = [
            "Revenue",
            "Gross Profit",
            "Operating Expenses",
            "EBITDA",
            "Net Income",
            "Cash Flow",
            "Customer Acquisition Cost",
            "Lifetime Value",
            "Churn Rate",
            "MRR",
        ]

        table = [headers]

        for i in range(min(rows, len(metrics))):
            row = [metrics[i]]

            # Generate values based on metric type
            if "Rate" in metrics[i] or "Churn" in metrics[i]:
                # Percentage values
                for _ in range(cols - 1):
                    row.append(f"{random.uniform(1, 10):.1f}%")
            elif "Cost" in metrics[i]:
                # Cost values
                for _ in range(cols - 1):
                    row.append(f"${random.randint(100, 500)}")
            else:
                # Revenue/monetary values
                for _ in range(cols - 1):
                    row.append(f"${random.randint(500000, 2000000):,.0f}")

            table.append(row)

        return table


class TagDataGenerator:
    """Generate realistic tag data for testing."""

    @staticmethod
    def generate_financial_tags(count: int = 10) -> List[Dict[str, Any]]:
        """Generate realistic financial tags."""
        tag_types = [
            ("currency", lambda: f"${random.randint(100000, 2000000):,.0f}"),
            ("percentage", lambda: f"{random.uniform(5, 50):.1f}%"),
            ("number", lambda: str(random.randint(1, 1000))),
            (
                "date",
                lambda: f"2024-{random.randint(1, 12):02d}-{random.randint(1, 28):02d}",
            ),
            (
                "text",
                lambda: random.choice(
                    ["Strong", "Moderate", "Excellent", "Good", "Improving"]
                ),
            ),
        ]

        tag_names = [
            "Total Revenue",
            "Gross Profit Margin",
            "Operating Expenses",
            "Net Income",
            "Cash Flow",
            "Customer Count",
            "Average Deal Size",
            "Growth Rate",
            "Market Share",
            "Customer Satisfaction",
            "Employee Count",
            "Burn Rate",
            "Runway Months",
            "Conversion Rate",
            "Retention Rate",
        ]

        tags = []
        for i in range(count):
            tag_type, value_generator = random.choice(tag_types)
            tag_name = tag_names[i % len(tag_names)]

            tag = {
                "id": f"tag_{uuid.uuid4().hex[:8]}",
                "label": tag_name,
                "value": value_generator(),
                "type": tag_type,
                "slideMetadata": {
                    "slideNumber": random.randint(1, 10),
                    "location": random.choice(
                        [
                            "top-left",
                            "top-right",
                            "center",
                            "bottom-left",
                            "bottom-right",
                        ]
                    ),
                    "fontSize": random.choice([12, 14, 16, 18, 20]),
                    "color": random.choice(
                        ["#000000", "#FF0000", "#00FF00", "#0000FF", "#800080"]
                    ),
                },
                "confidence": round(random.uniform(0.7, 0.98), 2),
                "lastUpdated": datetime.datetime.now().isoformat(),
                "source": random.choice(
                    ["manual", "extracted", "calculated", "imported"]
                ),
            }

            # Add dependencies for some tags
            if random.random() < 0.3 and i > 0:  # 30% chance of having dependencies
                tag["dependencies"] = [tags[random.randint(0, i - 1)]["id"]]

            tags.append(tag)

        return tags

    @staticmethod
    def generate_tag_update_scenario() -> Dict[str, Any]:
        """Generate a realistic tag update scenario."""
        base_tags = TagDataGenerator.generate_financial_tags(5)

        return {
            "original_tags": base_tags,
            "user_text": random.choice(
                [
                    "Update the revenue figures based on the latest quarterly results",
                    "Adjust all financial metrics to reflect the new market conditions",
                    "Please update these tags with the data from the attached report",
                    "Recalculate profit margins after the expense adjustments",
                    "Sync these tags with the updated forecast numbers",
                ]
            ),
            "linked_files": [
                {
                    "id": f"file_{uuid.uuid4().hex[:8]}",
                    "name": random.choice(
                        [
                            "Q4_Financial_Report.pdf",
                            "Updated_Forecast_2024.xlsx",
                            "Board_Presentation_Final.pptx",
                            "Market_Analysis_Report.pdf",
                            "Budget_Revision_2024.xlsx",
                        ]
                    ),
                    "gcsUrl": f"gs://fin-llm/user_{uuid.uuid4().hex[:8]}/document.pdf",
                    "uploadedAt": datetime.datetime.now().isoformat(),
                    "size": random.randint(100000, 5000000),
                }
            ],
            "expected_updates": random.randint(2, len(base_tags)),
        }


class ScenarioGenerator:
    """Generate complete test scenarios combining multiple data types."""

    @staticmethod
    def generate_quarterly_review_scenario() -> Dict[str, Any]:
        """Generate a complete quarterly review scenario."""
        revenue_data = FinancialDataGenerator.generate_quarterly_revenue()
        expense_data = FinancialDataGenerator.generate_expense_breakdown()
        kpi_data = FinancialDataGenerator.generate_kpi_metrics()
        slides = DocumentDataGenerator.generate_slide_content(8)
        tags = TagDataGenerator.generate_financial_tags(15)

        return {
            "scenario_name": "Q4 2024 Quarterly Business Review",
            "user_profile": {
                "id": f"user_{uuid.uuid4().hex[:8]}",
                "role": "CFO",
                "permissions": ["read", "write", "admin"],
            },
            "conversation": {
                "title": "Q4 2024 Financial Review and Planning",
                "messages": [
                    {
                        "role": "user",
                        "content": "I need to prepare the Q4 financial review presentation. Can you help me update all the metrics?",
                        "timestamp": datetime.datetime.now().isoformat(),
                    },
                    {
                        "role": "assistant",
                        "content": "I'll help you update the Q4 financial metrics. Please upload the latest financial reports.",
                        "timestamp": datetime.datetime.now().isoformat(),
                    },
                ],
            },
            "documents": [
                {
                    "name": "Q4_2024_Financial_Report.pdf",
                    "type": "financial_report",
                    "content_summary": "Comprehensive Q4 financial performance with revenue, expenses, and KPIs",
                    "key_metrics": revenue_data
                    + [
                        {"category": cat["category"], "amount": cat["amount"]}
                        for cat in expense_data
                    ],
                },
                {
                    "name": "Q4_Board_Presentation.pptx",
                    "type": "presentation",
                    "slides": slides,
                    "total_slides": len(slides),
                },
            ],
            "financial_data": {
                "revenue": revenue_data,
                "expenses": expense_data,
                "kpis": kpi_data,
            },
            "tags": tags,
            "processing_tasks": [
                {
                    "type": "autocomplete",
                    "description": "Complete revenue table for Q4",
                    "table_context": DocumentDataGenerator.generate_table_data(6, 5),
                },
                {
                    "type": "text_refine",
                    "description": "Improve slide content with specific metrics",
                    "slide_content": slides[:3],  # First 3 slides
                },
                {
                    "type": "tag_update",
                    "description": "Update all financial tags with Q4 data",
                    "tags_to_update": tags[:10],  # First 10 tags
                },
            ],
        }

    @staticmethod
    def generate_market_analysis_scenario() -> Dict[str, Any]:
        """Generate a market analysis scenario."""
        return {
            "scenario_name": "Market Analysis and Competitive Intelligence",
            "user_profile": {
                "id": f"user_{uuid.uuid4().hex[:8]}",
                "role": "Strategic Analyst",
                "permissions": ["read", "write"],
            },
            "conversation": {
                "title": "Competitive Market Analysis Q1 2025",
                "focus_areas": [
                    "market_size",
                    "competitor_analysis",
                    "growth_opportunities",
                ],
            },
            "documents": [
                {
                    "name": "Market_Research_Report_2024.pdf",
                    "type": "market_research",
                    "insights": [
                        "Market size: $5.2B",
                        "CAGR: 15.3%",
                        "Key players: 5 major competitors",
                    ],
                },
                {
                    "name": "Competitive_Analysis.xlsx",
                    "type": "spreadsheet",
                    "data_points": 150,
                },
            ],
            "tags": TagDataGenerator.generate_financial_tags(12),
            "expected_outcomes": {
                "market_size_estimate": "$5.2B",
                "growth_projection": "15-20%",
                "competitive_position": "Strong #3 player",
            },
        }

    @staticmethod
    def generate_error_scenarios() -> List[Dict[str, Any]]:
        """Generate various error scenarios for testing."""
        return [
            {
                "name": "Large File Processing",
                "description": "Test handling of very large files",
                "file_size": 50 * 1024 * 1024,  # 50MB
                "expected_behavior": "graceful_degradation",
            },
            {
                "name": "Corrupted Document",
                "description": "Test handling of corrupted/unreadable files",
                "file_content": b"corrupted_binary_data",
                "expected_behavior": "error_handling",
            },
            {
                "name": "Extreme Tag Count",
                "description": "Test with excessive number of tags",
                "tag_count": 1000,
                "expected_behavior": "performance_limits",
            },
            {
                "name": "Invalid JSON Structure",
                "description": "Test malformed request handling",
                "request_data": '{"invalid": json structure}',
                "expected_behavior": "validation_error",
            },
            {
                "name": "Service Timeout",
                "description": "Test handling of external service timeouts",
                "simulated_delay": 30,  # seconds
                "expected_behavior": "timeout_handling",
            },
        ]


# Convenience function to get all generators
def get_test_data_generators():
    """Get all test data generators for easy access."""
    return {
        "financial": FinancialDataGenerator(),
        "document": DocumentDataGenerator(),
        "tag": TagDataGenerator(),
        "scenario": ScenarioGenerator(),
    }


if __name__ == "__main__":
    # Demo usage
    generators = get_test_data_generators()

    print("=== Sample Financial Data ===")
    revenue_data = generators["financial"].generate_quarterly_revenue()
    for quarter in revenue_data:
        print(
            f"{quarter['quarter']}: {quarter['formatted_revenue']} ({quarter['growth_rate']} growth)"
        )

    print("\n=== Sample Tags ===")
    tags = generators["tag"].generate_financial_tags(5)
    for tag in tags:
        print(f"{tag['label']}: {tag['value']} ({tag['type']})")

    print("\n=== Complete Scenario ===")
    scenario = generators["scenario"].generate_quarterly_review_scenario()
    print(f"Scenario: {scenario['scenario_name']}")
    print(f"Documents: {len(scenario['documents'])}")
    print(f"Tags: {len(scenario['tags'])}")
    print(f"Processing Tasks: {len(scenario['processing_tasks'])}")
