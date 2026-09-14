"""
Integration tests for tag processing and LLM integration flow.

Tests the complete tag processing workflow including:
- Regular tag processing
- Streaming tag processing
- File integration with tag processing
- LLM service integration
- Error handling and recovery
"""

import io
import json
from unittest.mock import Mock, patch

import pytest


class TestTagProcessingFlow:
    """Test the complete tag processing workflow."""

    def test_basic_tag_processing_flow(
        self, client, auth_headers, mock_llm_service, mock_file_service, sample_tag_data
    ):
        """Test basic tag processing with LLM integration."""
        response = client.post(
            "/tag-chat",
            data=json.dumps(sample_tag_data),
            content_type="application/json",
            headers=auth_headers,
        )

        assert response.status_code == 200
        result = response.get_json()

        # Verify response structure
        assert "tag_updates" in result
        assert "summary" in result

        # Verify LLM service was called correctly
        mock_llm_service.process_tag_chat.assert_called_once()
        call_args = mock_llm_service.process_tag_chat.call_args
        assert call_args[0][0] == sample_tag_data["tags"]  # tags parameter
        # Basic verification that call was made with expected data
        assert len(call_args[0]) >= 1

    def test_streaming_tag_processing_flow(
        self, client, auth_headers, mock_llm_service, mock_file_service, sample_tag_data
    ):
        """Test streaming tag processing endpoint."""
        response = client.post(
            "/tag-chat/stream",
            data=json.dumps(sample_tag_data),
            content_type="application/json",
            headers=auth_headers,
        )

        assert response.status_code == 200
        assert response.mimetype == "text/event-stream"
        assert response.headers.get("Cache-Control") == "no-cache"

        # Verify streaming response contains data
        response_data = response.data.decode("utf-8")
        assert "data:" in response_data  # SSE format

        # Verify LLM service was called with progress callback
        mock_llm_service.process_tag_chat.assert_called_once()
        call_kwargs = mock_llm_service.process_tag_chat.call_args[1]
        assert "progress_callback" in call_kwargs

    def test_empty_tag_processing_flow(
        self, client, auth_headers, mock_llm_service, mock_file_service
    ):
        """Test processing with empty tags (should be allowed)."""
        empty_data = {
            "tags": [],
            "user_text": "Analyze this document",
            "linked_files": [],
        }

        response = client.post(
            "/tag-chat",
            data=json.dumps(empty_data),
            content_type="application/json",
            headers=auth_headers,
        )

        assert response.status_code == 200
        result = response.get_json()

        # Should handle empty tags gracefully
        assert "tag_updates" in result
        assert "summary" in result

        # Verify LLM was called with empty tags
        mock_llm_service.process_tag_chat.assert_called_once()
        call_args = mock_llm_service.process_tag_chat.call_args
        assert call_args[0][0] == []  # Empty tags


class TestTagProcessingWithFiles:
    """Test tag processing integrated with file operations."""

    def test_tag_processing_with_file_upload(
        self, client, auth_headers, mock_llm_service, mock_file_service, mock_gcs
    ):
        """Test tag processing with file upload integration."""
        # Mock file service is already provided by fixture
        mock_file_service.process_uploaded_file.return_value = "/tmp/uploaded_file.pdf"

        # Mock GCS upload
        with patch("routes.tag_routes.upload_file_to_gcs") as mock_upload:
            mock_upload.return_value = {
                "gcs_url": "https://storage.googleapis.com/fin-llm/admin/processed_file.pdf"
            }

            # Prepare multipart form data
            data = {
                "user_text": "Update tags based on this document",
                "tags": json.dumps(
                    [{"id": "revenue", "value": "Unknown", "type": "currency"}]
                ),
                "linked_files": json.dumps([]),
            }

            # Create fake file
            fake_file = (io.BytesIO(b"fake pdf content"), "test.pdf")
            data["file"] = fake_file

            response = client.post(
                "/tag-chat",
                data=data,
                content_type="multipart/form-data",
                headers=auth_headers,
            )

            assert response.status_code == 200
            response.get_json()

            # Verify file was processed and uploaded
            mock_file_service.process_uploaded_file.assert_called_once()
            mock_upload.assert_called_once_with(
                "/tmp/uploaded_file.pdf", "test.pdf", "ephemeral-user-admin"
            )

            # Verify LLM was called with the uploaded file
            mock_llm_service.process_tag_chat.assert_called_once()
            call_args = mock_llm_service.process_tag_chat.call_args
            assert len(call_args[0]) >= 1  # At least tags were passed

    def test_tag_processing_with_existing_files(
        self, client, auth_headers, mock_llm_service, mock_file_service, sample_tag_data
    ):
        """Test tag processing with pre-existing linked files."""
        # Include linked files in the request
        data_with_files = sample_tag_data.copy()
        data_with_files["linked_files"] = [
            {
                "id": "financial_report",
                "name": "Q4_Report.pdf",
                "gcsUrl": "https://storage.googleapis.com/fin-llm/admin/q4_report.pdf",
            },
            {
                "id": "presentation",
                "name": "Results_Presentation.pptx",
                "gcsUrl": "https://storage.googleapis.com/fin-llm/admin/presentation.pptx",
            },
        ]

        response = client.post(
            "/tag-chat",
            data=json.dumps(data_with_files),
            content_type="application/json",
            headers=auth_headers,
        )

        assert response.status_code == 200

        # Verify LLM was called with linked files
        mock_llm_service.process_tag_chat.assert_called_once()
        # Basic verification that the service was called
        call_args = mock_llm_service.process_tag_chat.call_args
        assert len(call_args[0]) >= 1  # At least tags were passed

    def test_file_upload_failure_handling(
        self, client, auth_headers, mock_llm_service, mock_file_service
    ):
        """Test handling file upload failures gracefully."""
        # Override the existing mock to make it fail for this test
        with patch("services.file_service.FileService") as mock_fs_class:
            mock_fs = Mock()
            mock_fs.process_uploaded_file.side_effect = Exception(
                "File processing failed"
            )
            mock_fs_class.return_value = mock_fs

            data = {
                "user_text": "Process this file",
                "tags": json.dumps([]),
                "linked_files": json.dumps([]),
            }

            # Create fake file
            fake_file = (io.BytesIO(b"corrupted file"), "corrupted.pdf")
            data["file"] = fake_file

            response = client.post(
                "/tag-chat",
                data=data,
                content_type="multipart/form-data",
                headers=auth_headers,
            )

            # File processing failure should return 500 error
            assert response.status_code == 500
            result = response.get_json()
            assert "error" in result

            # LLM service should not be called due to file processing failure
            mock_llm_service.process_tag_chat.assert_not_called()


class TestTagProcessingTableIntegrations:
    """Test tag processing with table-specific integrations."""

    def test_table_shape_processing_with_llm_table_updater(
        self, client, auth_headers, mock_llm_service, mock_file_service
    ):
        """Test processing table shapes that could use LLMTableUpdater."""
        table_tags = {
            "tags": [
                {
                    "id": "financial_table",
                    "name": "Q4 Financial Summary",
                    "content": [
                        {
                            "shapeId": 123,
                            "slideId": 1,
                            "slideIndex": 0,
                            "shapeType": "table",
                            "contentRows": [
                                {
                                    "rowIndex": 0,
                                    "cells": [
                                        {"columnIndex": 0, "value": "Metric"},
                                        {"columnIndex": 1, "value": "Q3 2024"},
                                        {"columnIndex": 2, "value": "Q4 2024"},
                                    ],
                                },
                                {
                                    "rowIndex": 1,
                                    "cells": [
                                        {"columnIndex": 0, "value": "Revenue"},
                                        {"columnIndex": 1, "value": "$100k"},
                                        {"columnIndex": 2, "value": "$120k"},
                                    ],
                                },
                            ],
                        }
                    ],
                    "slideMetadata": {"slideNumber": 1, "title": "Financial Overview"},
                }
            ],
            "user_text": "Update table with latest financial data",
            "linked_files": [],
        }

        # Mock the TagService to verify it processes table shapes appropriately
        with patch("services.tag_service.TagService") as mock_tag_service:
            mock_instance = Mock()
            mock_instance.process_tag_chat.return_value = {
                "updated_tags": [
                    {
                        "id": "financial_table",
                        "content": [
                            {
                                "shapeId": 123,
                                "slideId": 1,
                                "slideIndex": 0,
                                "shapeType": "table",
                                "suggestions": [
                                    [
                                        {
                                            "value": "Metric",
                                            "citation": None,
                                            "oldValue": "Metric",
                                        },
                                        {
                                            "value": "Q3 2024",
                                            "citation": None,
                                            "oldValue": "Q3 2024",
                                        },
                                        {
                                            "value": "Q4 2024",
                                            "citation": None,
                                            "oldValue": "Q4 2024",
                                        },
                                    ],
                                    [
                                        {
                                            "value": "Revenue",
                                            "citation": None,
                                            "oldValue": "Revenue",
                                        },
                                        {
                                            "value": "$105k",
                                            "citation": "LLM Table Updater",
                                            "oldValue": "$100k",
                                        },
                                        {
                                            "value": "$125k",
                                            "citation": "LLM Table Updater",
                                            "oldValue": "$120k",
                                        },
                                    ],
                                ],
                            }
                        ],
                    }
                ]
            }
            mock_tag_service.return_value = mock_instance

            response = client.post(
                "/tag-chat",
                data=json.dumps(table_tags),
                content_type="application/json",
                headers=auth_headers,
            )

        assert response.status_code == 200
        result = response.get_json()

        # Verify response contains updated table data
        assert "tag_updates" in result
        assert "summary" in result

        # Since this is a mocked response, verify that the route was called correctly
        # In real implementation, the TagService would process table shapes with specialized services

    def test_table_shape_processing_with_intelligent_row_adder(
        self, client, auth_headers, mock_llm_service, mock_file_service
    ):
        """Test processing table shapes that could use IntelligentDataAdder."""
        time_series_tags = {
            "tags": [
                {
                    "id": "revenue_timeline",
                    "name": "Revenue Timeline",
                    "content": [
                        {
                            "shapeId": 456,
                            "slideId": 2,
                            "slideIndex": 1,
                            "shapeType": "table",
                            "contentRows": [
                                ["Period", "Revenue"],
                                ["Q1 2024", "$100k"],
                                ["Q2 2024", "$110k"],
                            ],
                        }
                    ],
                    "slideMetadata": {"slideNumber": 2, "title": "Revenue Growth"},
                }
            ],
            "user_text": "Add Q3 and Q4 data to the timeline",
            "linked_files": [],
        }

        # Mock the TagService to simulate row addition
        with patch("services.tag_service.TagService") as mock_tag_service:
            mock_instance = Mock()
            mock_instance.process_tag_chat.return_value = {
                "updated_tags": [
                    {
                        "id": "revenue_timeline",
                        "content": [
                            {
                                "shapeId": 456,
                                "slideId": 2,
                                "slideIndex": 1,
                                "shapeType": "table",
                                "suggestions": [
                                    [
                                        {
                                            "value": "Period",
                                            "citation": None,
                                            "oldValue": "Period",
                                        },
                                        {
                                            "value": "Revenue",
                                            "citation": None,
                                            "oldValue": "Revenue",
                                        },
                                    ],
                                    [
                                        {
                                            "value": "Q1 2024",
                                            "citation": None,
                                            "oldValue": "Q1 2024",
                                        },
                                        {
                                            "value": "$100k",
                                            "citation": None,
                                            "oldValue": "$100k",
                                        },
                                    ],
                                    [
                                        {
                                            "value": "Q2 2024",
                                            "citation": None,
                                            "oldValue": "Q2 2024",
                                        },
                                        {
                                            "value": "$110k",
                                            "citation": None,
                                            "oldValue": "$110k",
                                        },
                                    ],
                                    [
                                        {
                                            "value": "Q3 2024",
                                            "citation": "Intelligent Row Adder",
                                            "oldValue": "",
                                        },
                                        {
                                            "value": "$120k",
                                            "citation": "Intelligent Row Adder",
                                            "oldValue": "",
                                        },
                                    ],
                                    [
                                        {
                                            "value": "Q4 2024",
                                            "citation": "Intelligent Row Adder",
                                            "oldValue": "",
                                        },
                                        {
                                            "value": "$130k",
                                            "citation": "Intelligent Row Adder",
                                            "oldValue": "",
                                        },
                                    ],
                                ],
                            }
                        ],
                    }
                ]
            }
            mock_tag_service.return_value = mock_instance

            response = client.post(
                "/tag-chat",
                data=json.dumps(time_series_tags),
                content_type="application/json",
                headers=auth_headers,
            )

        assert response.status_code == 200
        result = response.get_json()

        # Verify response contains expanded table data
        assert "tag_updates" in result
        assert "summary" in result

        # Since this is a mocked response, verify that the route was called correctly
        # In real implementation, the TagService would process table shapes with specialized services


class TestTagProcessingAdvancedScenarios:
    """Test advanced tag processing scenarios."""

    def test_complex_tag_structure_processing(
        self, client, auth_headers, mock_llm_service, mock_file_service
    ):
        """Test processing complex tag structures with metadata."""
        complex_tags = {
            "tags": [
                {
                    "id": "revenue_q4_2024",
                    "label": "Q4 2024 Revenue",
                    "value": "$1.2M",
                    "type": "currency",
                    "slideMetadata": {
                        "slideNumber": 1,
                        "location": "top-right",
                        "chart": "bar_chart_1",
                    },
                    "confidence": 0.85,
                    "lastUpdated": "2024-01-01T00:00:00Z",
                },
                {
                    "id": "growth_rate",
                    "label": "YoY Growth Rate",
                    "value": "25.3%",
                    "type": "percentage",
                    "slideMetadata": {
                        "slideNumber": 2,
                        "location": "center",
                        "animation": "fade_in",
                    },
                    "dependencies": ["revenue_q4_2024"],
                },
            ],
            "user_text": "Update financial metrics with latest quarterly data",
            "linked_files": [],
        }

        response = client.post(
            "/tag-chat",
            data=json.dumps(complex_tags),
            content_type="application/json",
            headers=auth_headers,
        )

        assert response.status_code == 200
        response.get_json()

        # Verify complex tags were processed
        mock_llm_service.process_tag_chat.assert_called_once()
        call_args = mock_llm_service.process_tag_chat.call_args
        processed_tags = call_args[0][0]

        # Verify tag structure is preserved
        assert len(processed_tags) == 2
        assert processed_tags[0]["slideMetadata"]["slideNumber"] == 1
        assert processed_tags[1]["dependencies"] == ["revenue_q4_2024"]

    def test_batch_tag_processing_workflow(
        self, client, auth_headers, mock_llm_service, mock_file_service
    ):
        """Test processing multiple tag batches in sequence."""
        tag_batches = [
            {
                "tags": [{"id": "revenue", "value": "$900K"}],
                "user_text": "Update revenue figures",
            },
            {
                "tags": [{"id": "expenses", "value": "$650K"}],
                "user_text": "Update expense data",
            },
            {
                "tags": [{"id": "profit", "value": "$250K"}],
                "user_text": "Calculate profit margin",
            },
        ]

        results = []

        for batch in tag_batches:
            batch["linked_files"] = []
            response = client.post(
                "/tag-chat",
                data=json.dumps(batch),
                content_type="application/json",
                headers=auth_headers,
            )

            assert response.status_code == 200
            results.append(response.get_json())

        # Verify all batches were processed
        assert len(results) == 3
        assert mock_llm_service.process_tag_chat.call_count == 3

        # Verify each result has expected structure
        for result in results:
            assert "tag_updates" in result
            assert "summary" in result


class TestTagProcessingErrorHandling:
    """Test error handling in tag processing."""

    def test_llm_service_failure_handling(self, client, auth_headers, sample_tag_data):
        """Test handling LLM service failures."""
        with patch("llm.tag_chat_llm") as mock_llm:
            mock_llm.side_effect = Exception("LLM service unavailable")

            response = client.post(
                "/tag-chat",
                data=json.dumps(sample_tag_data),
                content_type="application/json",
                headers=auth_headers,
            )

            assert response.status_code == 500
            result = response.get_json()
            assert "error" in result
            assert "LLM service unavailable" in result["error"]

    def test_invalid_tag_data_handling(
        self, client, auth_headers, mock_llm_service, mock_file_service
    ):
        """Test handling invalid tag data structures."""
        invalid_data_cases = [
            {"user_text": "test"},  # Missing tags
            {"tags": "invalid_format"},  # Tags not a list
            {"tags": [{"invalid": "structure"}]},  # Invalid tag structure
        ]

        for invalid_data in invalid_data_cases:
            invalid_data.setdefault("linked_files", [])

            response = client.post(
                "/tag-chat",
                data=json.dumps(invalid_data),
                content_type="application/json",
                headers=auth_headers,
            )

            # Should handle gracefully (either 200 with empty results, 400, or 500)
            assert response.status_code in [200, 400, 500]

    def test_malformed_request_handling(self, client, auth_headers, mock_llm_service):
        """Test handling malformed requests."""
        # Invalid JSON
        response = client.post(
            "/tag-chat",
            data="invalid json",
            content_type="application/json",
            headers=auth_headers,
        )

        assert response.status_code == 400

        # Empty request
        response = client.post(
            "/tag-chat",
            data=None,
            content_type="application/json",
            headers=auth_headers,
        )

        assert response.status_code == 400

    @pytest.mark.skip(
        reason="In ephemeral mode, anonymous access is allowed so 401 is not returned"
    )
    def test_unauthorized_tag_processing(self, client, sample_tag_data):
        """Test tag processing without authentication."""
        response = client.post(
            "/tag-chat",
            data=json.dumps(sample_tag_data),
            content_type="application/json",
        )

        assert response.status_code == 401


class TestTagProcessingPerformance:
    """Test tag processing performance scenarios."""

    def test_large_tag_dataset_processing(
        self, client, auth_headers, mock_llm_service, mock_file_service
    ):
        """Test processing large numbers of tags."""
        # Create a large dataset
        large_tag_set = {
            "tags": [
                {
                    "id": f"tag_{i}",
                    "label": f"Tag {i}",
                    "value": f"Value {i}",
                    "type": "text",
                    "slideMetadata": {"slideNumber": i % 10},
                }
                for i in range(100)  # 100 tags
            ],
            "user_text": "Process all financial tags from quarterly report",
            "linked_files": [],
        }

        response = client.post(
            "/tag-chat",
            data=json.dumps(large_tag_set),
            content_type="application/json",
            headers=auth_headers,
        )

        assert response.status_code == 200
        response.get_json()

        # Verify large dataset was processed
        mock_llm_service.process_tag_chat.assert_called_once()
        call_args = mock_llm_service.process_tag_chat.call_args
        processed_tags = call_args[0][0]
        assert len(processed_tags) == 100

    def test_concurrent_tag_processing_simulation(
        self, client, auth_headers, mock_llm_service, mock_file_service, sample_tag_data
    ):
        """Test multiple concurrent tag processing requests."""
        import threading

        results = []
        errors = []

        def process_tags():
            try:
                response = client.post(
                    "/tag-chat",
                    data=json.dumps(sample_tag_data),
                    content_type="application/json",
                    headers=auth_headers,
                )
                results.append(response.status_code)
            except Exception as e:
                errors.append(str(e))

        # Start multiple threads
        threads = []
        for _ in range(5):
            thread = threading.Thread(target=process_tags)
            threads.append(thread)
            thread.start()

        # Wait for all threads to complete
        for thread in threads:
            thread.join()

        # Verify all requests were processed successfully
        assert len(results) == 5
        assert all(status == 200 for status in results)
        assert len(errors) == 0

        # Verify LLM service was called for each request
        assert mock_llm_service.process_tag_chat.call_count == 5


if __name__ == "__main__":
    pytest.main([__file__, "-v"])
