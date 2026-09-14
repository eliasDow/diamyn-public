from datetime import datetime
from typing import List, Optional

from pydantic import BaseModel


class FileModel(BaseModel):
    id: str
    name: str
    url: str
    extension: str
    size: int
    created: datetime
    updated: datetime
    replaced: bool = False


class TagModel(BaseModel):
    id: str
    userWorkspaceId: str
    name: str
    label: str
    color: str
    fileIds: List[str]
    content: Optional[dict] = None
    source: Optional[str] = None
    createdAt: Optional[datetime] = None
    slideMetadata: Optional[dict] = None
    created: datetime
    updated: datetime


class WorkspaceModel(BaseModel):
    id: str
    userId: str
    fileHash: Optional[str] = None
    fileName: Optional[str] = None
    created: Optional[datetime] = None
    updated: Optional[datetime] = None


class ConversationAddRequest(BaseModel):
    conversationId: str


class ConversationAddResponse(BaseModel):
    success: bool


class FileIdsRequest(BaseModel):
    fileIds: List[str]


class BulkLinkAction(BaseModel):
    tagId: str
    fileIds: List[str]
    action: str  # 'link' or 'unlink'


class BulkLinkRequest(BaseModel):
    actions: List[BulkLinkAction]


class BulkLinkResult(BaseModel):
    tagId: str
    fileIds: List[str]


class BulkLinkResponse(BaseModel):
    results: List[BulkLinkResult]
