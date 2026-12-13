import math
from typing import Annotated, Literal
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from pydantic import BaseModel, ConfigDict, Field, StringConstraints, field_validator, model_validator

Name = Annotated[str, StringConstraints(pattern=r"^[a-zA-Z0-9_-]{1,64}$")]
Text = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=90)]
Verdict = Literal["climbing", "not_climbing", "inconclusive"]
Role = Literal["operator", "auditor", "admin"]


class Input(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)


class Site(Input):
    name: Text
    timezone: Text = "America/Argentina/Buenos_Aires"
    retention_days: int = Field(default=7, ge=1, le=30)

    @field_validator("timezone")
    @classmethod
    def validate_timezone(cls, value):
        try:
            ZoneInfo(value)
        except (ZoneInfoNotFoundError, ValueError):
            raise ValueError("Zona horaria inválida") from None
        return value


class Camera(Input):
    title: Text
    wall: Name
    inside: Name
    enabled: bool = False

    @model_validator(mode="after")
    def distinct(self):
        if self.wall == self.inside:
            raise ValueError("Las zonas tienen que ser distintas")
        return self


class CameraView(Camera):
    name: Name
    since: float


class CreateUser(Input):
    name: Name
    role: Role


class User(CreateUser):
    id: int


class Account(User):
    active: bool
    created_at: float


class Key(BaseModel):
    id: int
    token: str


class FrigateEvent(BaseModel):
    id: str = Field(pattern=r"^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$")
    camera: Name
    label: str
    zones: list[str]
    start_time: float
    end_time: float | None
    has_clip: bool = False
    false_positive: bool | None = False

    @model_validator(mode="after")
    def check_time(self):
        if not math.isfinite(self.start_time) or self.start_time <= 0:
            raise ValueError("start_time")
        if self.end_time is not None and not (self.start_time <= self.end_time < math.inf):
            raise ValueError("end_time")
        return self


class Decision(Input):
    result: Verdict
    observation: str = Field(min_length=1, max_length=320)


class Close(Input):
    disposition: Literal["relevant", "false_alert", "uncertain"]


class Label(Input):
    truth: Verdict


class Event(BaseModel):
    id: int
    camera: str
    started: float
    received: float
    ended: float | None
    wall: bool
    inside: bool
    has_clip: bool
    result: Verdict | None
    observation: str | None
    attempts: int
    issue: str | None
    analyzed: float | None
    alert_at: float | None
    owner: int | None
    taken_at: float | None
    closed_at: float | None
    disposition: str | None
    truth: Verdict | None
    reviewer: int | None
    state: Literal["open", "taken", "closed", "unalerted"]


class Audit(BaseModel):
    id: int
    at: float
    actor: str
    action: str
    subject: str


class CameraCheck(BaseModel):
    name: str
    exists: bool
    wall: bool
    inside: bool
    recording: bool


class Checks(BaseModel):
    frigate: Literal["ok", "unavailable"]
    ollama: Literal["ok", "unavailable", "missing_model"]
    cameras: list[CameraCheck]


class Service(BaseModel):
    service: str
    checked: float
    state: str
    last_ok: float | None


class Status(BaseModel):
    time: float
    model: str
    site_configured: bool
    enabled_cameras: int
    services: list[Service]
    pending: int
    open_alerts: int


class Metrics(BaseModel):
    events: int
    alerts: int
    analyzed: int
    labeled: int
    inconclusive: int
    false_alerts: int
    model_misses: int
    model_false_positives: int
    avg_alert_seconds: float | None
    avg_take_seconds: float | None
